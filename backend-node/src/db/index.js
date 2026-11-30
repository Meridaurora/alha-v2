/**
 * PostgreSQL connection pool and schema setup.
 *
 * The connection string comes from DATABASE_URL, e.g.
 *   postgres://postgres:password@localhost:5432/alha
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. See .env.example.');
  }
  return new Pool({ connectionString });
}

async function initSchema(pool) {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
}

module.exports = { createPool, initSchema };
