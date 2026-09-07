"""
utils.py — ALHA Health Logic & Utilities
=========================================
Contains:
  - BMI calculation and classification
  - Health recommendation engine (rule-based, explainable)
  - Arduino / BPM signal stabilization
  - Helper functions used by main.py

Design philosophy:
  The recommendation engine is intentionally rule-based and transparent so
  that every output can be explained during a presentation. Machine-learning
  predictions (model.joblib) are used as a secondary signal: they refine the
  final category but never override critical safety rules.
"""

import statistics
from collections import deque
from datetime import datetime


# ─── BMI ──────────────────────────────────────────────────────────────────────

def calculate_bmi(weight_kg: float, height_cm: float) -> float:
    """
    BMI = weight (kg) / height (m)²
    Returns 0.0 on invalid input to avoid crashes.
    """
    if height_cm <= 0 or weight_kg <= 0:
        return 0.0
    height_m = height_cm / 100.0
    return round(weight_kg / (height_m ** 2), 1)


def bmi_category(bmi: float) -> str:
    """
    WHO classification:
      < 18.5  → Underweight
      18.5–24.9 → Normal weight
      25–29.9   → Overweight
      ≥ 30      → Obese
    """
    if bmi <= 0:
        return "Unknown"
    if bmi < 18.5:
        return "Underweight"
    if bmi < 25.0:
        return "Normal weight"
    if bmi < 30.0:
        return "Overweight"
    return "Obese"


# ─── HEALTH RECOMMENDATION ENGINE ─────────────────────────────────────────────
#
# Input signals used:
#   age        – adjusts safe heart-rate thresholds and activity targets
#   bmi        – flags under/overweight; guides nutrition advice
#   water_ml   – evaluated against 30 ml/kg body weight baseline
#   sleep_hrs  – 7–9 hours is the adult optimal range
#   steps      – 8 000–10 000 steps/day is a well-established target
#   heart_rate – resting HR 60–100 bpm is normal; <50 or >100 prompts caution
#
# How recommendations are generated:
#   1. Each signal is evaluated independently and may add a finding.
#   2. Findings are combined into a final personalised paragraph.
#   3. An overall "wellness score" (0–100) is derived from the findings.
#   4. If an ML model is loaded it predicts a risk category, which is appended
#      as context — it does NOT override rule-based safety messages.
#
# Tone: professional wellness assistant; no emojis, no childish language.

def _age_adjusted_max_hr(age: int) -> int:
    """
    Tanaka formula for estimated maximum heart rate.
    220 − age  is the traditional formula; Tanaka (2001) gives 208 − 0.7×age.
    We use the traditional formula for simplicity and clear explainability.
    """
    return max(160, 220 - age)


def generate_recommendations(
    age: int,
    weight_kg: float,
    height_cm: float,
    water_ml: int,
    sleep_hrs: float,
    steps: int,
    ml_model=None,
) -> dict:
    """
    Generate personalised health recommendations.

    Returns a dict with:
      - summary      : one-sentence overall status
      - findings     : list of specific observations (each a short sentence)
      - advice       : list of actionable recommendations
      - wellness_score : integer 0–100
      - risk_level   : "Low" / "Moderate" / "High"
      - ml_prediction: string note from ML model if available (or None)
    """
    findings = []
    advice = []
    score = 100  # Start from 100 and deduct for each problem found

    bmi = calculate_bmi(weight_kg, height_cm)
    bmi_cat = bmi_category(bmi)

    # ── 1. BMI EVALUATION ─────────────────────────────────────────────────────
    if bmi > 0:
        if bmi < 18.5:
            findings.append(f"Your BMI is {bmi} ({bmi_cat}). Low body weight can affect immune function, bone density, and energy levels.")
            advice.append("Gradually increase caloric intake with nutrient-dense foods: nuts, legumes, whole grains, lean protein.")
            score -= 20
        elif bmi < 25.0:
            findings.append(f"Your BMI is {bmi} ({bmi_cat}). Your weight is within a healthy range.")
        elif bmi < 30.0:
            findings.append(f"Your BMI is {bmi} ({bmi_cat}). Modest weight reduction would reduce strain on your cardiovascular system and joints.")
            advice.append("Aim for a modest caloric deficit (300–500 kcal/day) through portion control and reduced processed food intake.")
            score -= 15
        else:
            findings.append(f"Your BMI is {bmi} ({bmi_cat}). Elevated BMI increases risk for type 2 diabetes, hypertension, and joint disease.")
            advice.append("Consult a registered dietitian for a structured weight management plan. Even a 5–10% reduction in body weight produces measurable health benefits.")
            score -= 30

    # ── 2. WATER INTAKE EVALUATION ────────────────────────────────────────────
    # General guideline: ~30 ml per kg of body weight per day
    water_target = int(weight_kg * 30) if weight_kg > 0 else 2000
    if water_ml < water_target * 0.6:
        findings.append(f"Your reported water intake ({water_ml} ml) is significantly below the estimated daily target (~{water_target} ml for your weight).")
        advice.append("Aim to drink water consistently throughout the day. Dehydration impairs cognitive function, thermoregulation, and metabolic efficiency.")
        score -= 20
    elif water_ml < water_target * 0.85:
        findings.append(f"Your water intake ({water_ml} ml) is slightly below the recommended level (~{water_target} ml).")
        advice.append("Increase daily water intake gradually. Consider keeping a water bottle accessible at all times.")
        score -= 10
    else:
        findings.append(f"Your hydration level ({water_ml} ml) meets or exceeds the daily target. Well done.")

    # ── 3. SLEEP EVALUATION ───────────────────────────────────────────────────
    # CDC and WHO adults: 7–9 hours; adolescents: 8–10 hours
    sleep_min = 8.0 if age < 18 else 7.0
    if sleep_hrs < 5.0:
        findings.append(f"You reported only {sleep_hrs} hours of sleep. Chronic sleep deprivation (<6 h) is associated with increased cortisol, impaired immune response, and metabolic dysregulation.")
        advice.append("Prioritise sleep hygiene: maintain a consistent sleep schedule, avoid screens 60 minutes before bed, and keep your sleeping environment cool and dark.")
        score -= 25
    elif sleep_hrs < sleep_min:
        findings.append(f"Your sleep duration ({sleep_hrs} h) is below the recommended minimum for your age group ({sleep_min}–9 h).")
        advice.append("Aim to extend sleep by 30–60 minutes per night. Even small improvements in sleep duration have measurable effects on mood and metabolic health.")
        score -= 15
    elif sleep_hrs > 9.5:
        findings.append(f"You reported {sleep_hrs} hours of sleep, which is above average. Consistently oversleeping may indicate fatigue, low activity, or an underlying health issue.")
        advice.append("If you consistently feel unrefreshed despite long sleep, consider discussing this with a healthcare provider.")
        score -= 5
    else:
        findings.append(f"Your sleep duration ({sleep_hrs} h) is within the healthy range.")

    # ── 4. STEP COUNT EVALUATION ──────────────────────────────────────────────
    if steps < 3000:
        findings.append(f"Your step count ({steps:,} steps) indicates a largely sedentary day. Sedentary behaviour is independently linked to cardiovascular disease, even in otherwise active individuals.")
        advice.append("Introduce short walking breaks every 60–90 minutes during prolonged sitting. A goal of 7,000–10,000 steps per day is associated with significantly reduced all-cause mortality.")
        score -= 20
    elif steps < 6000:
        findings.append(f"Your step count ({steps:,} steps) is below the commonly recommended 7,000–10,000 daily steps.")
        advice.append("Consider adding one 20–30 minute brisk walk to your daily routine.")
        score -= 10
    elif steps >= 10000:
        findings.append(f"Your step count ({steps:,} steps) exceeds the 10,000-step benchmark — excellent physical activity level.")
    else:
        findings.append(f"Your step count ({steps:,} steps) is within the acceptable range.")

    # ── 5. AGE-SPECIFIC NOTES ─────────────────────────────────────────────────
    if age >= 50:
        advice.append("At your age, prioritise resistance training to preserve muscle mass (sarcopenia), and ensure adequate calcium and vitamin D intake.")
    elif age < 25:
        advice.append("At your age, nutritional quality has a long-term impact on bone density and cardiovascular baseline. Establishing healthy habits now will compound over decades.")

    # ── 7. WELLNESS SCORE AND RISK LEVEL ──────────────────────────────────────
    score = max(0, min(100, score))
    if score >= 75:
        risk_level = "Low"
        summary = "Your overall health indicators are in a positive range. Maintain your current habits and address any flagged areas."
    elif score >= 50:
        risk_level = "Moderate"
        summary = "Several health indicators fall below optimal levels. Targeted improvements in the flagged areas could meaningfully enhance your wellbeing."
    else:
        risk_level = "High"
        summary = "Multiple health indicators are outside healthy ranges. The recommendations below are prioritised — consider consulting a healthcare professional."

    # ── 8. ML MODEL PREDICTION (optional, secondary signal) ───────────────────
    ml_prediction = None
    if ml_model is not None:
        try:
            features = [[age, bmi, water_ml, sleep_hrs, steps]]
            ml_cat = ml_model.predict(features)[0]
            ml_prediction = f"Predictive model assessment: {ml_cat}. (Used as a supplementary signal alongside rule-based analysis.)"
        except Exception:
            ml_prediction = None

    return {
        "bmi": bmi,
        "bmi_category": bmi_cat,
        "summary": summary,
        "findings": findings,
        "advice": advice,
        "wellness_score": score,
        "risk_level": risk_level,
        "ml_prediction": ml_prediction,
    }


# ─── ARDUINO / BPM SIGNAL STABILIZATION ──────────────────────────────────────
#
# Problem being solved:
#   Raw sensor readings from pulse-oximeter / photoplethysmography sensors on
#   Arduino are noisy. They can spike to impossible values (e.g. 250 bpm) or
#   drop to 0 between beats. The UI should not jump erratically.
#
# Approach:
#   1. Reject values outside physiologically plausible range (30–220 bpm).
#   2. Reject values that are > MAX_JUMP bpm away from the current stable average.
#   3. Keep a rolling window of WINDOW_SIZE accepted readings.
#   4. Use the median of the window as the stable output value (more robust to
#      outliers than mean).
#   5. Maintain a status string: "Waiting for stable signal" / "Stable reading" /
#      "No valid sensor data"

BPM_MIN = 30          # below this is physiologically implausible at rest
BPM_MAX = 220         # above this is physiologically implausible (max effort)
MAX_JUMP = 35         # reject if new reading differs from window median by more than this
WINDOW_SIZE = 8       # number of recent valid readings to keep
STABLE_THRESHOLD = 4  # need at least this many readings before calling it "stable"

# In-memory rolling window (one per server process; resets on restart)
_bpm_window: deque = deque(maxlen=WINDOW_SIZE)
_last_stable_value: int = 0
_last_update: datetime = datetime.min


def process_bpm_reading(raw_value) -> dict:
    """
    Accept a raw BPM value from the serial port and return a stabilised result.

    Args:
        raw_value: integer BPM from Arduino (may be noisy / None)

    Returns dict:
        bpm    : stabilised integer BPM (or last stable value while waiting)
        status : "Stable reading" | "Waiting for stable signal" | "No valid sensor data"
        raw    : the original raw value for debugging
    """
    global _last_stable_value, _last_update

    # ── Validate basic range ───────────────────────────────────────────────
    try:
        val = int(raw_value)
    except (TypeError, ValueError):
        return _bpm_response(_last_stable_value, "No valid sensor data", raw_value)

    # 0 or below BPM_MIN means no finger — distinct from a noisy spike
    if val == 0 or val < BPM_MIN:
        _bpm_window.clear()          # discard stale buffer when finger is removed
        return _bpm_response(None, "Finger not detected", raw_value)

    if val > BPM_MAX:
        return _bpm_response(_last_stable_value, "Unstable signal", raw_value)

    # ── Reject if jump is too large from current window median ────────────
    if len(_bpm_window) >= 3:
        current_median = statistics.median(_bpm_window)
        if abs(val - current_median) > MAX_JUMP:
            return _bpm_response(_last_stable_value, "Unstable signal", raw_value)

    # ── Accept reading into window ─────────────────────────────────────────
    _bpm_window.append(val)
    _last_update = datetime.now()

    if len(_bpm_window) >= STABLE_THRESHOLD:
        stable_bpm = int(statistics.median(_bpm_window))
        _last_stable_value = stable_bpm
        return _bpm_response(stable_bpm, "Stable reading", raw_value)
    else:
        return _bpm_response(None, "Waiting for stable signal", raw_value)


def _bpm_response(bpm, status: str, raw) -> dict:
    return {"bpm": bpm, "status": status, "raw": raw}


def reset_bpm_buffer():
    """Call this when the serial port is disconnected or reconnected."""
    global _last_stable_value, _last_update
    _bpm_window.clear()
    _last_stable_value = 0
    _last_update = datetime.min


# ─── ARDUINO / TEMPERATURE SIGNAL STABILIZATION ──────────────────────────────
#
# Problem being solved:
#   DS18B20 / NTC thermistor readings from Arduino can glitch (dropouts to
#   -127 °C on wire error, transient spikes). The UI must never show garbage.
#
# Approach (mirrors BPM design for consistency):
#   1. Reject values outside physiologically / environmentally plausible range
#      (10–50 °C for body/ambient; DS18B20 error sentinel −127 is auto-rejected).
#   2. Reject values that deviate > MAX_TEMP_JUMP from current rolling median.
#   3. Keep a rolling window of TEMP_WINDOW_SIZE accepted readings.
#   4. Publish median as stable output.

TEMP_MIN = 10.0          # °C — below this is a sensor error
TEMP_MAX = 50.0          # °C — above this is a sensor error
MAX_TEMP_JUMP = 3.0      # °C — reject if jump exceeds this
TEMP_WINDOW_SIZE = 6     # rolling window length
TEMP_STABLE_THRESHOLD = 3  # readings needed before "Stable"

_temp_window: deque = deque(maxlen=TEMP_WINDOW_SIZE)
_last_stable_temp: float = 0.0
_last_temp_update: datetime = datetime.min


def process_temperature_reading(raw_value) -> dict:
    """
    Accept a raw temperature reading (°C float) from the serial port and return
    a stabilised result.

    Arduino should send lines in the format:
        BPM:<int>
        TEMP:<float>
    This function handles only the TEMP portion.

    Returns dict:
        temp_c   : stabilised float °C (or last stable value while waiting)
        temp_f   : stabilised float °F
        status   : "Stable reading" | "Waiting for stable signal" | "No valid sensor data"
        raw      : original raw value
    """
    global _last_stable_temp, _last_temp_update

    try:
        val = float(raw_value)
    except (TypeError, ValueError):
        return _temp_response(_last_stable_temp, "No valid sensor data", raw_value)

    # DS18B20 wire-error sentinel is -127; also reject any implausible value
    if val < TEMP_MIN or val > TEMP_MAX:
        status = "Sensor error" if val <= -50 else "Waiting for stable signal"
        return _temp_response(_last_stable_temp, status, raw_value)

    if len(_temp_window) >= 3:
        current_median = statistics.median(_temp_window)
        if abs(val - current_median) > MAX_TEMP_JUMP:
            return _temp_response(_last_stable_temp, "Unstable signal", raw_value)

    _temp_window.append(val)
    _last_temp_update = datetime.now()

    if len(_temp_window) >= TEMP_STABLE_THRESHOLD:
        stable_temp = round(statistics.median(_temp_window), 1)
        _last_stable_temp = stable_temp
        return _temp_response(stable_temp, "Stable reading", raw_value)
    else:
        return _temp_response(None, "Waiting for stable signal", raw_value)


def _temp_response(temp_c, status: str, raw) -> dict:
    temp_f = round(temp_c * 9 / 5 + 32, 1) if temp_c is not None and temp_c != 0.0 else None
    return {"temp_c": temp_c if temp_c else None, "temp_f": temp_f, "status": status, "raw": raw}


def reset_temp_buffer():
    """Call this when the serial port is disconnected or reconnected."""
    global _last_stable_temp, _last_temp_update
    _temp_window.clear()
    _last_stable_temp = 0.0
    _last_temp_update = datetime.min


# ─── MISC HELPERS ─────────────────────────────────────────────────────────────

def safe_float(value, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def safe_int(value, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default
