# ALHA — AI Lifestyle Health Assistant

A full-stack health-tracking web app built end to end as an undergraduate
Computer Engineering project. ALHA combines a FastAPI backend, a custom
vanilla-JS frontend, live Arduino sensor input, and a small ML model to turn
biometric and lifestyle data into wellness scores and recommendations.

> ⚠️ Educational/demo project only — not a medical device. See [DISCLAIMER.md](DISCLAIMER.md).

## Features

- **JWT auth** — register / login with hashed passwords (passlib) and token-based sessions.
- **Health analysis** — combines BMI, heart rate and temperature into a wellness
  score with a `model.joblib` ML signal (app still runs if the model is absent).
- **Live sensor integration** — Arduino sketch (`ALHA_Sensor.ino`) streams pulse
  and DS18B20 temperature; BPM is stabilised with a rolling-median filter.
- **Calorie & food logging** — searchable Turkish/Arabic food database with fuzzy search.
- **Optional AI vision** — food-image analysis via the Anthropic API when
  `ANTHROPIC_API_KEY` is set (falls back gracefully when it isn't).
- **Cinematic "forest" UI theme** — custom CSS/JS visual layer.

## Tech stack

| Layer     | Tools |
|-----------|-------|
| Frontend  | HTML, CSS, vanilla JavaScript |
| Backend   | Python, FastAPI, SQLite, JWT (python-jose), passlib |
| ML        | joblib / scikit-learn |
| Hardware  | Arduino (pulse sensor + DS18B20) |
| AI        | Anthropic API (optional, for food-image vision) |

## Getting started

```bash
# 1. install backend dependencies
pip install -r requirements.txt

# 2. (optional) enable AI vision
export ANTHROPIC_API_KEY=sk-ant-...      # Windows: set ANTHROPIC_API_KEY=...
export ALHA_SECRET_KEY=your-own-secret   # recommended for JWT signing

# 3. run the backend (port 8000)
uvicorn main:app --port 8000

# 4. serve the frontend (port 3000) in a second terminal
python -m http.server 3000
```

Then open <http://localhost:3000>.
On Windows you can just run `start.bat`, which launches both servers.

## API overview

| Method | Endpoint         | Purpose |
|--------|------------------|---------|
| POST   | `/register`      | create account |
| POST   | `/login`         | get access token |
| POST   | `/predict`       | health analysis + recommendations |
| GET    | `/history`       | user history |
| POST   | `/log-food`      | calorie logging |
| GET    | `/search-food`   | food database search |
| GET    | `/serial-status` | Arduino BPM status |
| POST   | `/serial-bpm`    | receive BPM from the frontend serial reader |

## Author

**Zerda Yıldırım** — Üsküdar University, Computer Engineering, 2026


## Node.js / Express / PostgreSQL backend

The backend is also available as a **Node.js + Express + PostgreSQL** version in [`backend-node/`](backend-node/).
It implements the same REST API as the FastAPI version, so the frontend works with either backend without changes.

- **Express** REST API with JWT authentication and bcrypt password hashing
- **PostgreSQL** database (tested with a cloud-hosted Neon database)
- **ML model in JavaScript:** the scikit-learn logistic regression was exported to JSON and runs without Python
- **53 automated tests** (Jest + Supertest), run on every push with GitHub Actions
- Results checked against the Python version on 300 random inputs: identical scores, messages and predictions

**Run it (Windows):** set up `backend-node/.env` (see `backend-node/.env.example`), run `npm install` in `backend-node/`, then double-click `start-node.bat`.

Details, API table and migration notes: [`backend-node/README.md`](backend-node/README.md)
