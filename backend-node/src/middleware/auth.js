/**
 * Password hashing and JWT authentication.
 * Tokens carry the username in "sub" and expire after 8 hours,
 * the same as the FastAPI version.
 */
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const TOKEN_TTL = '8h';

function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
}

function verifyPassword(plain, hashed) {
  return bcrypt.compare(plain, hashed);
}

function createToken(username, secret) {
  return jwt.sign({ sub: username }, secret, { algorithm: 'HS256', expiresIn: TOKEN_TTL });
}

/** Express middleware: loads the current user into req.user, or answers 401. */
function requireAuth({ db, secret }) {
  return async (req, res, next) => {
    const unauthorized = () =>
      res.status(401).set('WWW-Authenticate', 'Bearer').json({ detail: 'Could not validate credentials.' });

    const header = req.get('Authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return unauthorized();

    let payload;
    try {
      payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    } catch {
      return unauthorized();
    }

    try {
      const { rows } = await db.query('SELECT id, username FROM users WHERE username = $1', [payload.sub]);
      if (rows.length === 0) return unauthorized();
      req.user = rows[0];
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { hashPassword, verifyPassword, createToken, requireAuth };
