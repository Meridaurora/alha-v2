-- ALHA PostgreSQL schema
-- Same tables as the original SQLite version, with PostgreSQL types.

CREATE TABLE IF NOT EXISTS users (
    id              SERIAL PRIMARY KEY,
    username        TEXT UNIQUE NOT NULL,
    hashed_password TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS health_logs (
    id             SERIAL PRIMARY KEY,
    user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    age            INTEGER,
    weight         REAL,
    height         REAL,
    water_ml       INTEGER,
    sleep_hrs      REAL,
    steps          INTEGER,
    heart_rate     INTEGER,
    bmi            REAL,
    bmi_category   TEXT,
    wellness_score INTEGER,
    risk_level     TEXT,
    summary        TEXT,
    logged_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS temp_logs (
    id        SERIAL PRIMARY KEY,
    user_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
    temp_c    REAL NOT NULL,
    temp_f    REAL NOT NULL,
    raw_value REAL,
    logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS food_logs (
    id        SERIAL PRIMARY KEY,
    user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    food_name TEXT NOT NULL,
    calories  INTEGER NOT NULL,
    serving   TEXT,
    logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_health_logs_user ON health_logs (user_id, logged_at);
CREATE INDEX IF NOT EXISTS idx_food_logs_user   ON food_logs (user_id, logged_at);
