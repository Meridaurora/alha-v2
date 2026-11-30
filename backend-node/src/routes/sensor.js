const express = require('express');

/**
 * Arduino endpoints. The browser reads the serial port (Web Serial API)
 * and posts raw values here; the server stabilizes them.
 */
module.exports = function sensorRoutes({ db, auth, bpm, temp }) {
  const router = express.Router();

  async function saveStableTemp(result, raw) {
    if (result.status === 'Stable reading' && result.temp_c !== null) {
      await db.query('INSERT INTO temp_logs (temp_c, temp_f, raw_value) VALUES ($1, $2, $3)', [
        result.temp_c,
        result.temp_f,
        Number.parseFloat(raw),
      ]);
    }
  }

  // POST /serial-bpm  { raw_bpm }
  router.post('/serial-bpm', (req, res) => {
    if (req.body?.raw_bpm === undefined) return res.status(422).json({ detail: "Field 'raw_bpm' is required." });
    return res.json(bpm.process(req.body.raw_bpm));
  });

  // POST /serial-temp  { raw_temp }
  router.post('/serial-temp', async (req, res, next) => {
    try {
      if (req.body?.raw_temp === undefined) return res.status(422).json({ detail: "Field 'raw_temp' is required." });
      const result = temp.process(req.body.raw_temp);
      await saveStableTemp(result, req.body.raw_temp);
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  // POST /serial-sensor  { raw_bpm?, raw_temp? } — both readings in one request
  router.post('/serial-sensor', async (req, res, next) => {
    try {
      const response = {};
      const body = req.body || {};
      if (body.raw_bpm !== undefined && body.raw_bpm !== null) {
        response.bpm_result = bpm.process(body.raw_bpm);
      }
      if (body.raw_temp !== undefined && body.raw_temp !== null) {
        response.temp_result = temp.process(body.raw_temp);
        await saveStableTemp(response.temp_result, body.raw_temp);
      }
      return res.json(response);
    } catch (err) {
      return next(err);
    }
  });

  // GET /serial-status — current stable values, without adding a reading
  router.get('/serial-status', (req, res) => {
    const b = bpm.status();
    const t = temp.status();
    return res.json({
      bpm: b.bpm,
      bpm_status: b.status,
      temp_c: t.temp_c,
      temp_f: t.temp_f,
      temp_status: t.status,
    });
  });

  // GET /temp-history
  router.get('/temp-history', auth, async (req, res, next) => {
    try {
      const n = Number.parseInt(req.query.limit, 10);
      const limit = Number.isInteger(n) && n > 0 ? Math.min(n, 500) : 50;
      const { rows } = await db.query(
        'SELECT temp_c, temp_f, raw_value, logged_at FROM temp_logs ORDER BY logged_at DESC, id DESC LIMIT $1',
        [limit],
      );
      return res.json(rows);
    } catch (err) {
      return next(err);
    }
  });

  // POST /serial-reset — clear buffers when the serial port disconnects
  router.post('/serial-reset', (req, res) => {
    bpm.reset();
    temp.reset();
    return res.json({ message: 'BPM and temperature buffers reset.' });
  });

  return router;
};
