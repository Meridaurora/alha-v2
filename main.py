"""
main.py — ALHA FastAPI Backend
================================
Endpoints (all preserved from original):
  POST /register
  POST /login
  POST /predict          — health analysis + recommendations
  GET  /history          — user history
  POST /log-food         — calorie logging
  GET  /search-food      — food database search
  GET  /serial-status    — Arduino BPM status
  POST /serial-bpm       — receive BPM from frontend serial reader

ML model (model.joblib) is loaded once at startup.
If the file is missing the app still runs; ML signal is simply omitted.
"""

import os
import uuid
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Depends, status, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel

from utils import (
    calculate_bmi,
    generate_recommendations,
    process_bpm_reading,
    process_temperature_reading,
    reset_bpm_buffer,
    reset_temp_buffer,
    safe_float,
    safe_int,
)
from food_data import search_food

# ─── CONFIG ───────────────────────────────────────────────────────────────────

SECRET_KEY = os.getenv("ALHA_SECRET_KEY", "alha-dev-secret-change-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 8  # 8-hour sessions

DB_PATH = "alha.db"

UPLOADS_DIR = Path("uploads")
UPLOADS_DIR.mkdir(exist_ok=True)

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
ALLOWED_IMAGE_EXTENSIONS = {"jpg", "jpeg", "png", "webp", "gif"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

# ─── APP INIT ─────────────────────────────────────────────────────────────────

app = FastAPI(title="ALHA — AI Lifestyle Health Assistant", version="2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")

# ─── ML MODEL (optional) ──────────────────────────────────────────────────────

ml_model = None
try:
    import joblib
    ml_model = joblib.load("model.joblib")
    print("[ALHA] ML model loaded successfully.")
except Exception as e:
    print(f"[ALHA] ML model not loaded ({e}). Rule-based recommendations will be used.")

# ─── DATABASE ─────────────────────────────────────────────────────────────────

def get_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def init_db():
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    c = conn.cursor()
    c.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            hashed_password TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS health_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            age INTEGER,
            weight REAL,
            height REAL,
            water_ml INTEGER,
            sleep_hrs REAL,
            steps INTEGER,
            heart_rate INTEGER,
            bmi REAL,
            bmi_category TEXT,
            wellness_score INTEGER,
            risk_level TEXT,
            summary TEXT,
            logged_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS temp_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            temp_c REAL NOT NULL,
            temp_f REAL NOT NULL,
            raw_value REAL,
            logged_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)
    c.execute("""
        CREATE TABLE IF NOT EXISTS food_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            food_name TEXT NOT NULL,
            calories INTEGER NOT NULL,
            serving TEXT,
            logged_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    conn.close()


init_db()

# ─── AUTH HELPERS ─────────────────────────────────────────────────────────────

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def hash_password(plain: str) -> str:
    return pwd_context.hash(plain)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode["exp"] = expire
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


async def get_current_user(token: str = Depends(oauth2_scheme), db: sqlite3.Connection = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = db.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    if user is None:
        raise credentials_exception
    return user

# ─── SCHEMAS ──────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    username: str
    password: str


class HealthInput(BaseModel):
    age: int
    weight: float       # kg
    height: float       # cm
    water_ml: int
    sleep_hrs: float
    steps: int
    heart_rate: Optional[int] = None  # None when sensor not connected; 0 is not a valid BPM


class FoodLogRequest(BaseModel):
    food_name: str
    calories: int
    serving: Optional[str] = ""


class BPMPayload(BaseModel):
    raw_bpm: int


class TemperaturePayload(BaseModel):
    raw_temp: float  # °C from Arduino


class SensorPayload(BaseModel):
    """Combined payload when Arduino sends both BPM and TEMP in one POST."""
    raw_bpm: Optional[int] = None
    raw_temp: Optional[float] = None


# ─── AUTH ENDPOINTS ───────────────────────────────────────────────────────────

@app.post("/register")
def register(req: RegisterRequest, db: sqlite3.Connection = Depends(get_db)):
    existing = db.execute("SELECT id FROM users WHERE username = ?", (req.username,)).fetchone()
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists.")
    hashed = hash_password(req.password)
    db.execute("INSERT INTO users (username, hashed_password) VALUES (?, ?)", (req.username, hashed))
    db.commit()
    return {"message": "Account created successfully."}


@app.post("/login")
def login(form: OAuth2PasswordRequestForm = Depends(), db: sqlite3.Connection = Depends(get_db)):
    user = db.execute("SELECT * FROM users WHERE username = ?", (form.username,)).fetchone()
    if not user or not verify_password(form.password, user["hashed_password"]):
        raise HTTPException(status_code=401, detail="Incorrect username or password.")
    token = create_access_token({"sub": user["username"]})
    return {"access_token": token, "token_type": "bearer", "username": user["username"]}

# ─── HEALTH ANALYSIS ENDPOINT ─────────────────────────────────────────────────

@app.post("/predict")
def predict(
    data: HealthInput,
    current_user=Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
):
    """
    Main health analysis endpoint.
    Calls generate_recommendations() from utils.py (fully explainable logic).
    Saves result to health_logs table.
    """
    result = generate_recommendations(
        age=data.age,
        weight_kg=data.weight,
        height_cm=data.height,
        water_ml=data.water_ml,
        sleep_hrs=data.sleep_hrs,
        steps=data.steps,
        ml_model=ml_model,
    )

    # Persist to database
    db.execute(
        """INSERT INTO health_logs
           (user_id, age, weight, height, water_ml, sleep_hrs, steps, heart_rate,
            bmi, bmi_category, wellness_score, risk_level, summary)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            current_user["id"],
            data.age, data.weight, data.height, data.water_ml,
            data.sleep_hrs, data.steps, data.heart_rate,
            result["bmi"], result["bmi_category"],
            result["wellness_score"], result["risk_level"], result["summary"],
        ),
    )
    db.commit()
    return result


# ─── HISTORY ENDPOINT ─────────────────────────────────────────────────────────

@app.get("/history")
def history(
    limit: int = 10,
    current_user=Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
):
    rows = db.execute(
        """SELECT id, age, weight, height, water_ml, sleep_hrs, steps, heart_rate,
                  bmi, bmi_category, wellness_score, risk_level, summary, logged_at
           FROM health_logs WHERE user_id = ?
           ORDER BY logged_at DESC LIMIT ?""",
        (current_user["id"], limit),
    ).fetchall()
    return [dict(r) for r in rows]


# ─── FOOD / CALORIE ENDPOINTS ─────────────────────────────────────────────────

@app.get("/search-food")
def search_food_endpoint(q: str = "", limit: int = 5):
    """
    Search the food database. Supports partial name and alias matching.
    All food names are in English. Turkish and Arabic foods are included.
    """
    if not q or len(q) < 2:
        return {"results": []}
    results = search_food(q, top_n=limit)
    return {"results": results}


@app.post("/log-food")
def log_food(
    req: FoodLogRequest,
    current_user=Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
):
    db.execute(
        "INSERT INTO food_logs (user_id, food_name, calories, serving) VALUES (?, ?, ?, ?)",
        (current_user["id"], req.food_name, req.calories, req.serving),
    )
    db.commit()
    return {"message": f"Logged {req.food_name} ({req.calories} kcal)."}


@app.get("/food-history")
def food_history(
    limit: int = 50,
    current_user=Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
):
    rows = db.execute(
        """SELECT id, food_name, calories, serving, logged_at
           FROM food_logs WHERE user_id = ?
           ORDER BY logged_at DESC LIMIT ?""",
        (current_user["id"], limit),
    ).fetchall()
    return [dict(r) for r in rows]


@app.delete("/food-history/{entry_id}")
def delete_food_entry(
    entry_id: int,
    current_user=Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
):
    result = db.execute(
        "DELETE FROM food_logs WHERE id = ? AND user_id = ?",
        (entry_id, current_user["id"]),
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Entry not found.")
    return {"message": "Deleted."}


@app.delete("/history/{entry_id}")
def delete_health_entry(
    entry_id: int,
    current_user=Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
):
    result = db.execute(
        "DELETE FROM health_logs WHERE id = ? AND user_id = ?",
        (entry_id, current_user["id"]),
    )
    db.commit()
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Entry not found.")
    return {"message": "Deleted."}


# ─── ARDUINO / BPM ENDPOINTS ──────────────────────────────────────────────────

@app.post("/serial-bpm")
def receive_bpm(payload: BPMPayload):
    """
    Receive a raw BPM reading from the frontend serial reader.
    Applies outlier rejection and rolling-median smoothing (see utils.py).
    Returns stabilised BPM and a human-readable status string.
    """
    result = process_bpm_reading(payload.raw_bpm)
    return result


@app.post("/serial-temp")
def receive_temp(payload: TemperaturePayload, db: sqlite3.Connection = Depends(get_db)):
    """
    Receive a raw temperature reading (°C) from the frontend serial reader.
    Applies the same outlier-rejection and rolling-median pipeline as BPM.
    Persists every stable reading to temp_logs for history and trend analysis.
    """
    result = process_temperature_reading(payload.raw_temp)
    if result["status"] == "Stable reading" and result["temp_c"] is not None:
        db.execute(
            "INSERT INTO temp_logs (temp_c, temp_f, raw_value) VALUES (?, ?, ?)",
            (result["temp_c"], result["temp_f"], payload.raw_temp),
        )
        db.commit()
    return result


@app.post("/serial-sensor")
def receive_sensor(payload: SensorPayload, db: sqlite3.Connection = Depends(get_db)):
    """
    Combined endpoint — Arduino sends both BPM and TEMP in one JSON POST.
    Returns both stabilised values in a single response to reduce HTTP overhead.
    """
    response = {}
    if payload.raw_bpm is not None:
        response["bpm_result"] = process_bpm_reading(payload.raw_bpm)
    if payload.raw_temp is not None:
        temp_result = process_temperature_reading(payload.raw_temp)
        response["temp_result"] = temp_result
        if temp_result["status"] == "Stable reading" and temp_result["temp_c"] is not None:
            db.execute(
                "INSERT INTO temp_logs (temp_c, temp_f, raw_value) VALUES (?, ?, ?)",
                (temp_result["temp_c"], temp_result["temp_f"], payload.raw_temp),
            )
            db.commit()
    return response


@app.get("/serial-status")
def serial_status():
    """Returns current stabilised BPM + TEMP and status without consuming a new reading."""
    from utils import _last_stable_value, _bpm_window, _last_stable_temp, _temp_window
    import statistics
    if len(_bpm_window) >= 4:
        bpm = int(statistics.median(_bpm_window))
        bpm_status = "Stable reading"
    elif len(_bpm_window) > 0:
        bpm = None
        bpm_status = "Waiting for stable signal"
    else:
        bpm = None
        bpm_status = "No valid sensor data"

    if len(_temp_window) >= 3:
        temp_c = round(statistics.median(_temp_window), 1)
        temp_f = round(temp_c * 9 / 5 + 32, 1)
        temp_status = "Stable reading"
    else:
        temp_c = _last_stable_temp if _last_stable_temp else None
        temp_f = round(temp_c * 9 / 5 + 32, 1) if temp_c else None
        temp_status = "Waiting for stable signal" if temp_c else "No valid sensor data"

    return {
        "bpm": bpm or _last_stable_value or None,
        "bpm_status": bpm_status,
        "temp_c": temp_c,
        "temp_f": temp_f,
        "temp_status": temp_status,
    }


@app.get("/temp-history")
def temp_history(
    limit: int = 50,
    current_user=Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db),
):
    """Returns recent stable temperature readings for the current user's session."""
    rows = db.execute(
        "SELECT temp_c, temp_f, raw_value, logged_at FROM temp_logs ORDER BY logged_at DESC LIMIT ?",
        (limit,),
    ).fetchall()
    return [dict(r) for r in rows]


@app.post("/serial-reset")
def serial_reset():
    """Reset the BPM and temperature rolling buffers (call when serial port disconnects)."""
    reset_bpm_buffer()
    reset_temp_buffer()
    return {"message": "BPM and temperature buffers reset."}


# ─── FOOD PHOTO UPLOAD ────────────────────────────────────────────────────────

def _vision_identify_food(image_bytes: bytes, media_type: str) -> str | None:
    """
    Send the image to Claude and ask it to identify the food.
    Returns a short English food name string, or None on any failure.
    Uses the cheapest/fastest model to keep latency low.
    """
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        return None

    try:
        import anthropic
        import base64

        client = anthropic.Anthropic(api_key=api_key)
        b64 = base64.standard_b64encode(image_bytes).decode("utf-8")

        msg = client.messages.create(
            model="claude-haiku-4-5-20251001",
            max_tokens=64,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": media_type,
                                "data": b64,
                            },
                        },
                        {
                            "type": "text",
                            "text": (
                                "Look at this image and identify the main food item. "
                                "Reply with only the food name in English, nothing else. "
                                "Keep it short (1-4 words). "
                                "Examples: 'Doner Kebab', 'Caesar Salad', 'Shakshuka'. "
                                "If you cannot identify a food, reply with 'unknown'."
                            ),
                        },
                    ],
                }
            ],
        )
        label = msg.content[0].text.strip().strip("'\".,").strip()
        return label if label.lower() != "unknown" else None
    except Exception as e:
        print(f"[ALHA] Vision API error: {e}")
        return None


def _match_food_in_db(label: str) -> dict | None:
    """
    Try to find the best matching food in the local database for the given label.
    Uses the existing search_food function, which supports partial and alias matching.
    Returns the top result dict or None.
    """
    if not label:
        return None
    from food_data import search_food
    results = search_food(label, top_n=1)
    return results[0] if results else None


@app.post("/upload-food-photo")
async def upload_food_photo(file: UploadFile = File(...)):
    """
    Accept a food photo, run Claude Vision to identify it, then match the result
    against the local food database.  Always requires user confirmation before
    calories are logged — the frontend never auto-logs.
    """
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Only image files are allowed (JPEG, PNG, WebP, GIF).",
        )

    contents = await file.read()

    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Image must be 5 MB or smaller.")

    original_ext = ""
    if file.filename and "." in file.filename:
        original_ext = file.filename.rsplit(".", 1)[-1].lower()
    safe_ext = original_ext if original_ext in ALLOWED_IMAGE_EXTENSIONS else "jpg"

    unique_name = f"{uuid.uuid4().hex}.{safe_ext}"
    save_path = UPLOADS_DIR / unique_name
    save_path.write_bytes(contents)

    # Map content_type to the exact string Anthropic expects
    media_map = {
        "image/jpeg": "image/jpeg",
        "image/png":  "image/png",
        "image/webp": "image/webp",
        "image/gif":  "image/gif",
    }
    media_type = media_map.get(file.content_type, "image/jpeg")

    # Vision identification
    vision_label = _vision_identify_food(contents, media_type)

    # Match against local database
    db_match = _match_food_in_db(vision_label) if vision_label else None

    if db_match:
        return {
            "filename": unique_name,
            "prototype_label": db_match["name"],
            "prototype_calories": db_match["calories"],
            "prototype_serving": db_match["serving"],
            "prototype_category": db_match["category"],
            "vision_raw": vision_label,
            "matched_from_db": True,
            "is_prototype": False,
            "note": (
                f"Claude Vision identified: '{vision_label}'. "
                "Matched to your food database. Please confirm before logging."
            ),
        }

    # Vision ran but found no DB match — return raw label with 0 calories so user can search manually
    if vision_label:
        return {
            "filename": unique_name,
            "prototype_label": vision_label,
            "prototype_calories": None,
            "prototype_serving": None,
            "prototype_category": None,
            "vision_raw": vision_label,
            "matched_from_db": False,
            "is_prototype": False,
            "note": (
                f"Claude Vision identified: '{vision_label}', "
                "but it is not in the food database. "
                "Please search for the closest match below."
            ),
        }

    # Fallback: ANTHROPIC_API_KEY not set or vision failed — use random suggestion
    import random
    from food_data import FOOD_DATABASE
    suggestion = random.choice(FOOD_DATABASE)
    return {
        "filename": unique_name,
        "prototype_label": suggestion["name"],
        "prototype_calories": suggestion["calories"],
        "prototype_serving": suggestion["serving"],
        "prototype_category": suggestion["category"],
        "vision_raw": None,
        "matched_from_db": False,
        "is_prototype": True,
        "note": (
            "Prototype only — AI vision unavailable (ANTHROPIC_API_KEY not set). "
            "Please confirm or search the correct food before logging."
        ),
    }


# ─── HEALTH CHECK ─────────────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"service": "ALHA — AI Lifestyle Health Assistant", "version": "2.0", "status": "running"}
