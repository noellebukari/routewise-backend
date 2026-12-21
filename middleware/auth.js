const { pool } = require('../config/db');

async function sessionUser(req) {
  const userId = req.session?.userId;
  if (!userId) return null;

  // Read the current role on each request so permission changes take effect immediately.
  const result = await pool.query(
    'SELECT id, full_name, email, role FROM users WHERE id = $1',
    [userId]
  );
  return result.rows[0] || null;
}

async function requireAuth(req, res, next) {
  req.user = await sessionUser(req);
  if (!req.user) return res.status(401).json({ message: 'Please log in.' });
  next();
}

// Use after requireAuth on admin-only routes.
function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ message: 'Please log in.' });
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Administrator access required.' });
  }
  next();
}

module.exports = { sessionUser, requireAuth, requireAdmin };
