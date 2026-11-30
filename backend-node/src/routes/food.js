const express = require('express');
const { searchFood } = require('../services/foodSearch');
const { validateBody } = require('../middleware/validate');

const clampLimit = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isInteger(n) && n > 0 ? Math.min(n, 500) : fallback;
};

module.exports = function foodRoutes({ db, auth }) {
  const router = express.Router();

  // GET /search-food?q=...&limit=5 — public, no login needed
  router.get('/search-food', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    if (q.length < 2) return res.json({ results: [] });
    return res.json({ results: searchFood(q, clampLimit(req.query.limit, 5)) });
  });

  // POST /log-food — save a food entry for the current user
  router.post(
    '/log-food',
    auth,
    validateBody({
      food_name: { type: 'string', required: true },
      calories: { type: 'int', required: true },
      serving: { type: 'string', required: false, default: '' },
    }),
    async (req, res, next) => {
      try {
        const { food_name: foodName, calories, serving } = req.valid;
        await db.query(
          'INSERT INTO food_logs (user_id, food_name, calories, serving) VALUES ($1, $2, $3, $4)',
          [req.user.id, foodName, calories, serving],
        );
        return res.status(201).json({ message: `Logged ${foodName} (${calories} kcal).` });
      } catch (err) {
        return next(err);
      }
    },
  );

  // GET /food-history
  router.get('/food-history', auth, async (req, res, next) => {
    try {
      const { rows } = await db.query(
        `SELECT id, food_name, calories, serving, logged_at
           FROM food_logs WHERE user_id = $1
          ORDER BY logged_at DESC, id DESC LIMIT $2`,
        [req.user.id, clampLimit(req.query.limit, 50)],
      );
      return res.json(rows);
    } catch (err) {
      return next(err);
    }
  });

  // DELETE /food-history/:id
  router.delete('/food-history/:id', auth, async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id)) return res.status(422).json({ detail: 'Invalid id.' });
      const result = await db.query('DELETE FROM food_logs WHERE id = $1 AND user_id = $2', [id, req.user.id]);
      if (result.rowCount === 0) return res.status(404).json({ detail: 'Entry not found.' });
      return res.json({ message: 'Deleted.' });
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
