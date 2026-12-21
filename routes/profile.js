const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const validateEmail = require('../utils/validateEmail');

const router = express.Router();
const editable = ['full_name', 'email', 'home_area', 'work_or_campus_area'];
const profileColumns = 'id, full_name, email, home_area, work_or_campus_area, role, created_at';

router.use(requireAuth);

router.get('/', async (req, res) => {
  const result = await pool.query(
    `SELECT ${profileColumns} FROM users WHERE id = $1`, [req.user.id]
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Profile not found.' });
  res.set('Cache-Control', 'no-store').json({ user: result.rows[0] });
});

function validateChanges(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) {
    return 'Send a JSON object with at least one profile field.';
  }
  for (const [field, value] of Object.entries(body)) {
    if (!editable.includes(field)) return 'Only full_name, email, home_area and work_or_campus_area can be edited.';
    if (value === null && field.endsWith('_area')) continue;
    if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) {
      return `${field} must be text without control characters.`;
    }
    const text = value.trim();
    if (field === 'full_name' && (!text || text.length > 120)) {
      return 'Enter a full name of up to 120 characters.';
    }
    if (field === 'email' && validateEmail(text)) return 'Enter a valid email address.';
    if (field.endsWith('_area') && text.length > 100) return 'Areas can have up to 100 characters.';
  }
}

router.patch('/', express.json(), async (req, res) => {
  const problem = validateChanges(req.body);
  if (problem) return res.status(400).json({ message: problem });

  // Only fixed column names enter the SQL. All values use placeholders.
  const fields = editable.filter(field => Object.hasOwn(req.body, field));
  const values = fields.map(field => {
    const text = req.body[field]?.trim();
    return field === 'email' ? text.toLowerCase() : text || null;
  });
  const assignments = fields.map((field, index) => `${field} = $${index + 2}`);

  try {
    const result = await pool.query(
      `UPDATE users SET ${assignments.join(', ')} WHERE id = $1 RETURNING ${profileColumns}`,
      [req.user.id, ...values]
    );
    if (!result.rowCount) return res.status(404).json({ message: 'Profile not found.' });
    res.set('Cache-Control', 'no-store').json({ message: 'Profile updated.', user: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'This email is already registered.' });
    }
    throw error;
  }
});

module.exports = router;
