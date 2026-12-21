const validateEmail = require('../utils/validateEmail');
const express = require('express');
const bcrypt = require('bcryptjs');
const { pool, logDatabaseError } = require('../config/db');
const { cookieName, cookieOptions } = require('../config/session');
const { requireAuth, sessionUser } = require('../middleware/auth');
const { promisify } = require('node:util');
const { randomBytes } = require('node:crypto');

// Compare even for unknown emails to keep failure timing similar.
const dummyHash = bcrypt.hashSync(randomBytes(32).toString('hex'), 12);

const router = express.Router();
const allowedFields = ['full_name', 'email', 'password', 'home_area', 'work_or_campus_area'];

function validateRegistration(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Send registration details as a JSON object.';
  }
  if (Object.hasOwn(body, 'role')) return 'You cannot choose a role during registration.';
  if (Object.keys(body).some(key => !allowedFields.includes(key))) {
    return 'Unexpected registration field.';
  }

  const { full_name, email, password } = body;
  if (typeof full_name !== 'string' || !full_name.trim() || full_name.trim().length > 120) {
    return 'Enter a full name of up to 120 characters.';
  }
  const problem = validateCredentials(email, password);
  if (problem) return problem;
  for (const field of ['home_area', 'work_or_campus_area']) {
    const area = body[field];
    if (area != null && (typeof area !== 'string' || area.trim().length > 100)) {
      return 'Each area must be text of up to 100 characters.';
    }
  }
  if (Object.values(body).some(value => value && /[\u0000-\u001f\u007f]/.test(value))) {
    return 'Registration fields cannot contain control characters.';
  }
}

function validateCredentials(email, password) {
  const problem = validateEmail(email);
  if (problem) return problem;
  if (typeof password !== 'string' || [...password].length < 8 || !password.trim()) {
    return 'Enter a password of at least 8 characters that is not all whitespace.';
  }
  // bcrypt only uses the first 72 bytes of a password.
  if (bcrypt.truncates(password)) return 'Password must be at most 72 UTF-8 bytes.';

  if (/[\u0000-\u001f\u007f]/.test(email + password)) {
    return 'Credentials cannot contain control characters.';
  }
}

router.post('/register', express.json(), async (req, res) => {
  const problem = validateRegistration(req.body);
  if (problem) return res.status(400).json({ message: problem });

  const { full_name, email, password, home_area, work_or_campus_area } = req.body;
  try {
    const hash = await bcrypt.hash(password, 12);
    // PostgreSQL assigns the commuter role and handles simultaneous duplicate requests.
    const result = await pool.query(
      'INSERT INTO users (full_name, email, password_hash, home_area, work_or_campus_area) ' +
      'VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING',
      [full_name.trim(), email.trim().toLowerCase(), hash,
        home_area?.trim() || null, work_or_campus_area?.trim() || null]
    );
    if (!result.rowCount) {
      return res.status(409).json({ message: 'This email is already registered.' });
    }
    res.status(201).json({ message: 'Registration successful.' });
  } catch (error) {
    logDatabaseError(error);
    res.status(500).json({ message: 'Registration failed. Please try again later.' });
  }
});

router.post('/login', express.json(), async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' ||
      Object.keys(req.body).some(key => !['email', 'password'].includes(key))) {
    return res.status(400).json({ message: 'Send only email and password as text.' });
  }
  const invalid = { message: 'Invalid email or password.' };
  if (validateCredentials(email, password)) return res.status(401).json(invalid);

  const result = await pool.query('SELECT id, password_hash FROM users WHERE email = $1',
    [email.trim().toLowerCase()]);
  const user = result.rows[0];
  const matches = await bcrypt.compare(password, user?.password_hash || dummyHash);
  if (!user || !matches) return res.status(401).json(invalid);

  // Replace any previous session before attaching the authenticated ID.
  await promisify(req.session.regenerate).call(req.session);
  await pool.query('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1', [user.id]);
  req.session.userId = user.id;
  await promisify(req.session.save).call(req.session);
  res.json({ message: 'Login successful.' });
});

router.get('/session', async (req, res) => {
  res.set('Cache-Control', 'no-store').json({ user: await sessionUser(req) });
});

router.get('/me', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store').json({ user: req.user });
});

router.post('/logout', async (req, res) => {
  await promisify(req.session.destroy).call(req.session);
  res.clearCookie(cookieName, cookieOptions);
  res.json({ message: 'Logout successful.' });
});

module.exports = router;
