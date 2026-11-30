require('dotenv').config();

const { createApp } = require('./app');
const { createPool, initSchema } = require('./db');
const { loadModel } = require('./services/model');

const PORT = Number(process.env.PORT) || 8000;
const SECRET = process.env.ALHA_SECRET_KEY || 'alha-dev-secret-change-in-production';

async function main() {
  const db = createPool();
  await initSchema(db);
  console.log('[ALHA] PostgreSQL connected, schema ready.');

  let model = null;
  try {
    model = loadModel();
    console.log('[ALHA] ML model loaded.');
  } catch (err) {
    console.log(`[ALHA] ML model not loaded (${err.message}). Rule-based analysis only.`);
  }

  const app = createApp({ db, secret: SECRET, model });
  app.listen(PORT, () => console.log(`[ALHA] Backend running on http://localhost:${PORT}`));
}

main().catch((err) => {
  console.error('[ALHA] Failed to start:', err.message);
  process.exit(1);
});
