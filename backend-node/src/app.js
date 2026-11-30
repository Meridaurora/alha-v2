/**
 * Express application factory.
 *
 * Dependencies (database, model, secret) are passed in, so tests can run
 * the real app against an in-memory PostgreSQL (pg-mem) without a server.
 */
const express = require('express');
const cors = require('cors');

const { requireAuth } = require('./middleware/auth');
const { BpmStabilizer, TemperatureStabilizer } = require('./services/sensor');
const authRoutes = require('./routes/auth');
const healthRoutes = require('./routes/health');
const foodRoutes = require('./routes/food');
const sensorRoutes = require('./routes/sensor');

function createApp({ db, secret, model = null, logger = console }) {
  if (!db) throw new Error('createApp needs a database pool (db).');
  if (!secret) throw new Error('createApp needs a JWT secret.');

  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: false })); // /login receives form data

  const auth = requireAuth({ db, secret });
  const bpm = new BpmStabilizer();
  const temp = new TemperatureStabilizer();

  app.get('/', (req, res) =>
    res.json({ service: 'ALHA — AI Lifestyle Health Assistant', version: '3.0-node', status: 'running' }),
  );

  app.use(authRoutes({ db, secret }));
  app.use(healthRoutes({ db, auth, model }));
  app.use(foodRoutes({ db, auth }));
  app.use(sensorRoutes({ db, auth, bpm, temp }));

  // Unknown route
  app.use((req, res) => res.status(404).json({ detail: 'Not Found' }));

  // Error handler: malformed JSON → 400, everything else → 500 (details logged, not sent)
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ detail: 'Malformed JSON body.' });
    }
    logger.error('[ALHA] Unhandled error:', err);
    return res.status(500).json({ detail: 'Internal server error.' });
  });

  return app;
}

module.exports = { createApp };
