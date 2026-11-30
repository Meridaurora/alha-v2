const express = require('express');
const { hashPassword, verifyPassword, createToken } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');

module.exports = function authRoutes({ db, secret }) {
  const router = express.Router();
  const credentials = validateBody({
    username: { type: 'string', required: true },
    password: { type: 'string', required: true },
  });

  // POST /register  (JSON body)
  router.post('/register', credentials, async (req, res, next) => {
    try {
      const { username, password } = req.valid;
      const existing = await db.query('SELECT id FROM users WHERE username = $1', [username]);
      if (existing.rows.length > 0) {
        return res.status(400).json({ detail: 'Username already exists.' });
      }
      const hashed = await hashPassword(password);
      await db.query('INSERT INTO users (username, hashed_password) VALUES ($1, $2)', [username, hashed]);
      return res.status(201).json({ message: 'Account created successfully.' });
    } catch (err) {
      return next(err);
    }
  });

  // POST /login  (form-urlencoded body, as the frontend sends it)
  router.post('/login', credentials, async (req, res, next) => {
    try {
      const { username, password } = req.valid;
      const { rows } = await db.query('SELECT * FROM users WHERE username = $1', [username]);
      const user = rows[0];
      if (!user || !(await verifyPassword(password, user.hashed_password))) {
        return res.status(401).json({ detail: 'Incorrect username or password.' });
      }
      return res.json({
        access_token: createToken(user.username, secret),
        token_type: 'bearer',
        username: user.username,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
};
