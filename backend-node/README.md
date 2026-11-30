# ALHA Backend — Node.js / Express / PostgreSQL

This is the Node.js version of the ALHA (AI Lifestyle Health Assistant) backend.
The original backend was written in **Python / FastAPI / SQLite**; this version
re-implements the same REST API with **Express** and **PostgreSQL**, so the
existing JavaScript frontend works without any changes.

> Educational project. Not a medical device and not medical advice. See `../DISCLAIMER.md`.

## Tech stack

| Layer | Technology |
|---|---|
| Runtime / framework | Node.js 18+, Express 4 |
| Database | PostgreSQL (`pg` driver, parameterized queries) |
| Auth | JWT (`jsonwebtoken`, HS256, 8 h tokens) + bcrypt password hashing |
| ML | Logistic regression trained in scikit-learn, exported to JSON and run in plain JavaScript |
| Tests | Jest + Supertest, in-memory PostgreSQL (`pg-mem`) — 53 tests |
| CI | GitHub Actions runs the test suite on every push |

## Project structure

```
backend-node/
├── src/
│   ├── app.js              # Express app factory (dependencies injected → testable)
│   ├── server.js           # Entry point: connects PostgreSQL, loads model, starts server
│   ├── db/
│   │   ├── index.js        # Connection pool + schema setup
│   │   └── schema.sql      # Tables: users, health_logs, food_logs, temp_logs
│   ├── middleware/
│   │   ├── auth.js         # bcrypt, JWT, requireAuth middleware
│   │   └── validate.js     # Request body validation (422 on bad input)
│   ├── routes/             # auth, health, food, sensor
│   ├── services/
│   │   ├── health.js       # BMI + rule-based wellness engine
│   │   ├── model.js        # Logistic regression inference
│   │   ├── sensor.js       # BPM / temperature rolling-median stabilizers
│   │   └── foodSearch.js   # Scored food search (Turkish / Arabic aliases)
│   └── data/
│       ├── foods.json      # 86-item food database
│       └── model.json      # Exported model parameters
└── tests/
    ├── unit/               # Pure logic: health engine, sensors, model, search
    └── integration/        # Real HTTP requests through the whole app
```

## API

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/register` | – | Create an account (JSON) |
| POST | `/login` | – | Log in (form data) → JWT |
| POST | `/predict` | ✔ | Health analysis + recommendations, saved to history |
| GET | `/history?limit=10` | ✔ | Latest analyses of the current user |
| DELETE | `/history/:id` | ✔ | Delete own analysis |
| GET | `/search-food?q=&limit=5` | – | Search the food database |
| POST | `/log-food` | ✔ | Log a food entry |
| GET | `/food-history?limit=50` | ✔ | Food log of the current user |
| DELETE | `/food-history/:id` | ✔ | Delete own food entry |
| POST | `/serial-bpm` | – | Raw BPM from the browser's serial reader → stabilized value |
| POST | `/serial-temp` | – | Raw temperature → stabilized value (stable values saved) |
| POST | `/serial-sensor` | – | BPM and temperature in one request |
| GET | `/serial-status` | – | Current stable BPM and temperature |
| GET | `/temp-history` | ✔ | Saved temperature readings |
| POST | `/serial-reset` | – | Clear sensor buffers |

Errors use the same shape as FastAPI: `{ "detail": "..." }`, with
`400` (bad request), `401` (not logged in), `404` (not found / not yours),
`422` (invalid fields) and `500` (server error, details only in the log).

## Running it

1. Install [Node.js](https://nodejs.org) (18 or newer) and [PostgreSQL](https://www.postgresql.org/download/).
2. Create a database:
   ```
   psql -U postgres -c "CREATE DATABASE alha;"
   ```
3. Configure and install:
   ```
   cd backend-node
   copy .env.example .env      (macOS/Linux: cp .env.example .env)
   npm install
   ```
   Edit `.env` and set your PostgreSQL password in `DATABASE_URL`.
4. Start: `npm start` (tables are created automatically), or double-click
   `start-node.bat` in the project root to start the backend, the frontend and the browser together.

## Tests

```
npm test
```

Tests do not need a running PostgreSQL: they run the real Express app against
an in-memory PostgreSQL (`pg-mem`). They cover the wellness engine,
sensor stabilization, model inference, food search, authentication,
validation errors, and that users cannot read or delete each other's data.

## Migration notes (FastAPI → Express)

- **Same API contract.** Paths, request bodies, response fields and error
  format match the FastAPI version, so the frontend did not need changes.
- **Same results.** The Node logic was checked against the Python originals on
  300 random inputs: identical wellness scores, risk levels and messages, and
  identical model predictions.
- **ML without Python.** The scikit-learn pipeline (StandardScaler +
  LogisticRegression) was exported as numbers (`model.json`). Inference is
  scaling plus a dot product per class, so no Python runtime is needed.
- **SQLite → PostgreSQL.** `SERIAL` keys, foreign keys with `ON DELETE`,
  indexes on `(user_id, logged_at)`, and `TIMESTAMPTZ`, so times reach the
  browser with their time zone and display in the user's local time.
- **Testable design.** `createApp()` receives the database, secret and model
  as parameters (dependency injection), and the sensor buffers are class
  instances instead of module globals.
- **Not ported:** the food-photo endpoint (`/upload-food-photo`), which needed
  a paid vision API and was removed from the project.
