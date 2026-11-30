/**
 * Integration tests: real HTTP requests against the Express app,
 * with an in-memory PostgreSQL database.
 */
const request = require('supertest');
const { createTestApp, loginAs, sampleInput } = require('../helpers');

let app;
beforeEach(() => {
  ({ app } = createTestApp());
});

describe('health check', () => {
  test('GET / reports the service is running', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('running');
  });

  test('unknown routes answer 404 with a detail message', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body.detail).toBe('Not Found');
  });
});

describe('auth', () => {
  test('register → 201, duplicate username → 400', async () => {
    const first = await request(app).post('/register').send({ username: 'ali', password: 'pw123456' });
    expect(first.status).toBe(201);
    const again = await request(app).post('/register').send({ username: 'ali', password: 'pw123456' });
    expect(again.status).toBe(400);
    expect(again.body.detail).toBe('Username already exists.');
  });

  test('register without a password → 422', async () => {
    const res = await request(app).post('/register').send({ username: 'ali' });
    expect(res.status).toBe(422);
  });

  test('login with form data returns a bearer token', async () => {
    await request(app).post('/register').send({ username: 'ayse', password: 'pw123456' });
    const res = await request(app).post('/login').type('form').send({ username: 'ayse', password: 'pw123456' });
    expect(res.status).toBe(200);
    expect(res.body.token_type).toBe('bearer');
    expect(res.body.access_token).toEqual(expect.any(String));
  });

  test('wrong password → 401', async () => {
    await request(app).post('/register').send({ username: 'ayse', password: 'pw123456' });
    const res = await request(app).post('/login').type('form').send({ username: 'ayse', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  test('protected routes reject missing or bad tokens with 401', async () => {
    expect((await request(app).get('/history')).status).toBe(401);
    const bad = await request(app).get('/history').set('Authorization', 'Bearer not-a-token');
    expect(bad.status).toBe(401);
  });

  test('malformed JSON → 400', async () => {
    const res = await request(app).post('/register').set('Content-Type', 'application/json').send('{"username":');
    expect(res.status).toBe(400);
  });
});

describe('health analysis', () => {
  test('POST /predict returns the analysis and saves it to history', async () => {
    const token = await loginAs(app);
    const res = await request(app).post('/predict').set('Authorization', token).send(sampleInput);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ bmi: 22, bmi_category: 'Normal weight', risk_level: 'Low' });
    expect(res.body.ml_prediction).toMatch(/Predictive model assessment/);

    const history = await request(app).get('/history').set('Authorization', token);
    expect(history.body).toHaveLength(1);
    expect(history.body[0].wellness_score).toBe(res.body.wellness_score);
  });

  test('heart_rate is optional', async () => {
    const token = await loginAs(app);
    const { heart_rate: _ignored, ...withoutHr } = sampleInput;
    const res = await request(app).post('/predict').set('Authorization', token).send(withoutHr);
    expect(res.status).toBe(200);
  });

  test('invalid fields → 422', async () => {
    const token = await loginAs(app);
    const res = await request(app).post('/predict').set('Authorization', token).send({ ...sampleInput, age: 'abc' });
    expect(res.status).toBe(422);
  });

  test('users cannot see or delete each other’s history', async () => {
    const zerda = await loginAs(app, 'zerda');
    const other = await loginAs(app, 'other');
    await request(app).post('/predict').set('Authorization', zerda).send(sampleInput);

    const otherHistory = await request(app).get('/history').set('Authorization', other);
    expect(otherHistory.body).toHaveLength(0);

    const [entry] = (await request(app).get('/history').set('Authorization', zerda)).body;
    const del = await request(app).delete(`/history/${entry.id}`).set('Authorization', other);
    expect(del.status).toBe(404);

    const ownDel = await request(app).delete(`/history/${entry.id}`).set('Authorization', zerda);
    expect(ownDel.status).toBe(200);
  });
});

describe('food', () => {
  test('GET /search-food needs at least 2 characters', async () => {
    expect((await request(app).get('/search-food?q=a')).body.results).toEqual([]);
    const res = await request(app).get('/search-food?q=simit&limit=3');
    expect(res.body.results[0].name).toBe('Simit');
  });

  test('log, list and delete a food entry', async () => {
    const token = await loginAs(app);
    const logged = await request(app)
      .post('/log-food')
      .set('Authorization', token)
      .send({ food_name: 'Simit', calories: 290, serving: '1 simit' });
    expect(logged.status).toBe(201);

    const list = await request(app).get('/food-history').set('Authorization', token);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ food_name: 'Simit', calories: 290 });

    const del = await request(app).delete(`/food-history/${list.body[0].id}`).set('Authorization', token);
    expect(del.status).toBe(200);
    const again = await request(app).delete(`/food-history/${list.body[0].id}`).set('Authorization', token);
    expect(again.status).toBe(404);
  });
});

describe('Arduino sensor endpoints', () => {
  test('BPM stabilizes after 4 readings', async () => {
    let res;
    for (const v of [70, 72, 74, 76]) {
      res = await request(app).post('/serial-bpm').send({ raw_bpm: v });
    }
    expect(res.body).toMatchObject({ bpm: 73, status: 'Stable reading' });

    const status = await request(app).get('/serial-status');
    expect(status.body.bpm).toBe(73);
  });

  test('stable temperature readings are saved to temp_logs', async () => {
    for (const v of [36.5, 36.6, 36.7]) {
      await request(app).post('/serial-sensor').send({ raw_temp: v, raw_bpm: 72 });
    }
    const token = await loginAs(app);
    const history = await request(app).get('/temp-history').set('Authorization', token);
    expect(history.body).toHaveLength(1);
    expect(history.body[0].temp_c).toBeCloseTo(36.6);
  });

  test('serial-reset clears the buffers', async () => {
    for (const v of [70, 72, 74, 76]) await request(app).post('/serial-bpm').send({ raw_bpm: v });
    await request(app).post('/serial-reset');
    const status = await request(app).get('/serial-status');
    expect(status.body.bpm_status).toBe('No valid sensor data');
  });
});
