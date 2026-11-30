/**
 * Test helpers: a real Express app backed by an in-memory PostgreSQL (pg-mem),
 * so the integration tests run without installing a database.
 */
const fs = require('fs');
const path = require('path');
const { newDb } = require('pg-mem');
const request = require('supertest');
const { createApp } = require('../src/app');
const { loadModel } = require('../src/services/model');

const SECRET = 'test-secret';

function createTestDb() {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  const schema = fs.readFileSync(path.join(__dirname, '..', 'src', 'db', 'schema.sql'), 'utf8');
  mem.public.none(schema);
  return pool;
}

function createTestApp() {
  const db = createTestDb();
  const silent = { error: () => {} };
  const app = createApp({ db, secret: SECRET, model: loadModel(), logger: silent });
  return { app, db };
}

/** Registers a user, logs in, and returns the Authorization header value. */
async function loginAs(app, username = 'zerda', password = 'secret123') {
  await request(app).post('/register').send({ username, password });
  const res = await request(app).post('/login').type('form').send({ username, password });
  return `Bearer ${res.body.access_token}`;
}

const sampleInput = {
  age: 23,
  weight: 60,
  height: 165,
  water_ml: 2000,
  sleep_hrs: 7.5,
  steps: 8000,
  heart_rate: 72,
};

module.exports = { SECRET, createTestApp, loginAs, sampleInput };
