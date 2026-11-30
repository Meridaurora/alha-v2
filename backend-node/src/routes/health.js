const express = require('express');
const { generateRecommendations } = require('../services/health');
const { validateBody } = require('../middleware/validate');

const clampLimit = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isInteger(n) && n > 0 ? Math.min(n, 500) : fallback;
};

module.exports = function healthRoutes({ db, auth, model }) {
  const router = express.Router();

  // POST /predict — health analysis + recommendations, saved to health_logs
  router.post(
    '/predict',
    auth,
    validateBody({
      age: { type: 'int', required: true },
      weight: { type: 'number', required: true },
      height: { type: 'number', required: true },
      water_ml: { type: 'int', required: true },
      sleep_hrs: { type: 'number', required: true },
      steps: { type: 'int', required: true },
      heart_rate: { type: 'int', required: false },
    }),
    async (req, res, next) => {
      try {
        const d = req.valid;
        const result = generateRecommendations(
          {
            age: d.age,
            weightKg: d.weight,
            heightCm: d.height,
            waterMl: d.water_ml,
            sleepHrs: d.sleep_hrs,
            steps: d.steps,
          },
          model,
        );

        await db.query(
          `INSERT INTO health_logs
             (user_id, age, weight, height, water_ml, sleep_hrs, steps, heart_rate,
              bmi, bmi_category, wellness_score, risk_level, summary)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [
            req.user.id, d.age, d.weight, d.height, d.water_ml, d.sleep_hrs, d.steps, d.heart_rate,
            result.bmi, result.bmi_category, result.wellness_score, result.risk_level, result.summary,
          ],
        );
        return res.json(result);
      } catch (err) {
        return next(err);
      }
    },
  );

  // GET /history — the user's latest analyses
  router.get('/history', auth, async (req, res, next) => {
    try {
      const { rows } = await db.query(
        `SELECT id, age, weight, height, water_ml, sleep_hrs, steps, heart_rate,
                bmi, bmi_category, wellness_score, risk_level, summary, logged_at
           FROM health_logs WHERE user_id = $1
          ORDER BY logged_at DESC, id DESC LIMIT $2`,
        [req.user.id, clampLimit(req.query.limit, 10)],
      );
      return res.json(rows);
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /history/:id — only the owner can delete an entry
  router.delete('/history/:id', auth, async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id)) return res.status(422).json({ detail: 'Invalid id.' });
      const result = await db.query('DELETE FROM health_logs WHERE id = $1 AND user_id = $2', [id, req.user.id]);
      if (result.rowCount === 0) return res.status(404).json({ detail: 'Entry not found.' });
      return res.json({ message: 'Deleted.' });
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
