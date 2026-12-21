const express = require('express');
const { pool } = require('../config/db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { fields: routeFields, validateRoute } = require('../utils/routeValidation');
const { findCategory, validateGuide } = require('../utils/guideValidation');

const router = express.Router();
const guideFields = ['title', 'category', 'content'];
const statuses = ['pending', 'approved', 'rejected'];

// Check the session and current database role before parsing any admin input.
router.use(requireAuth, requireAdmin, express.json());
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const acceptsFields = req.method === 'POST' ||
    (req.method === 'PATCH' && /^\/(routes|safety-guides)\/[^/]+\/?$/i.test(req.path));
  if (!acceptsFields && req.body && (Array.isArray(req.body) || Object.keys(req.body).length)) {
    return res.status(400).json({ message: 'This action does not accept request fields.' });
  }
  const allowStatus = req.method === 'GET' && /^\/routes\/?$/i.test(req.path);
  if (Object.keys(req.query).some(key => !allowStatus || key !== 'status')) {
    return res.status(400).json({ message: 'Unexpected query parameter.' });
  }
  next();
});
router.param('id', (req, res, next, id) => {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    return res.status(400).json({ message: 'Enter a valid positive ID.' });
  }
  next();
});

function respond(res, result, name, message) {
  if (!result.rowCount) return res.status(404).json({ message: 'Record not found.' });
  res.json({ message, [name]: result.rows[0] });
}

router.get('/analytics', async (req, res) => {
  // Combine one summary row per table so multiple reports never multiply route counts.
  const result = await pool.query(`
    SELECT * FROM (
      SELECT COUNT(*)::int AS total_routes,
             (COUNT(*) FILTER (WHERE status = 'approved'))::int AS approved_routes,
             (COUNT(*) FILTER (WHERE status = 'pending'))::int AS pending_routes,
             (COUNT(*) FILTER (WHERE status = 'rejected'))::int AS rejected_routes
      FROM routes
    ) AS route_counts
    CROSS JOIN (
      SELECT COUNT(*)::int AS total_delay_reports,
             (COUNT(*) FILTER (WHERE is_flagged))::int AS flagged_reports
      FROM delay_reports
    ) AS report_counts
    CROSS JOIN (
      SELECT COUNT(*)::int AS active_commuters
      FROM users
      WHERE role = 'commuter'
        AND last_login BETWEEN CURRENT_TIMESTAMP - INTERVAL '30 days' AND CURRENT_TIMESTAMP
    ) AS commuter_count
  `);
  res.json(result.rows[0]);
});

router.get('/routes', async (req, res) => {
  const status = req.query.status;
  if (status !== undefined && !statuses.includes(status)) {
    return res.status(400).json({ message: 'Choose pending, approved or rejected.' });
  }
  const result = await pool.query(
    'SELECT * FROM routes WHERE ($1::text IS NULL OR status = $1) ORDER BY created_at DESC, id DESC',
    [status ?? null]
  );
  res.json(result.rows);
});

function setStatus(status) {
  return async (req, res) => {
    const result = await pool.query('UPDATE routes SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]);
    respond(res, result, 'route', `Route ${status}.`);
  };
}
router.patch('/routes/:id/approve', setStatus('approved'));
router.patch('/routes/:id/reject', setStatus('rejected'));

function validFields(body, fields) {
  return body && typeof body === 'object' && !Array.isArray(body) &&
    Object.keys(body).length > 0 && Object.keys(body).every(key => fields.includes(key));
}

// Table and column names come only from the fixed lists below. Bind all request values.
function editRecord(table, name, fields, validate) {
  return async (req, res) => {
    if (!validFields(req.body, fields)) {
      return res.status(400).json({ message: 'Provide one or more of: ' + fields.join(', ') });
    }
    const current = await pool.query(`SELECT ${fields.join(', ')} FROM ${table} WHERE id = $1`, [req.params.id]);
    if (!current.rowCount) return res.status(404).json({ message: 'Record not found.' });

    // Validate the full result (including unchanged locations), but write only supplied fields.
    const problem = validate({ ...current.rows[0], ...req.body });
    if (problem) return res.status(400).json({ message: problem });
    const changed = fields.filter(field => Object.hasOwn(req.body, field));
    const values = changed.map(field => {
      const value = req.body[field];
      if (field === 'category') return findCategory(value);
      return typeof value === 'string' ? value.trim() : value;
    });
    const assignments = changed.map((field, i) => `${field} = $${i + 2}`);
    const result = await pool.query(
      `UPDATE ${table} SET ${assignments.join(', ')} WHERE id = $1 RETURNING *`,
      [req.params.id, ...values]
    );
    respond(res, result, name, 'Changes saved.');
  };
}

router.patch('/routes/:id', editRecord('routes', 'route', routeFields, validateRoute));
router.delete('/routes/:id', async (req, res) => {
  const result = await pool.query('DELETE FROM routes WHERE id = $1 RETURNING id', [req.params.id]);
  respond(res, result, 'route', 'Route deleted.');
});

router.get('/reports', async (req, res) => {
  const result = await pool.query(
    `SELECT d.id, d.route_id, d.report_type, d.description, d.estimated_delay,
            d.is_flagged, d.created_at, r.origin, r.destination, r.transit_mode, r.status AS route_status
     FROM delay_reports d JOIN routes r ON r.id = d.route_id
     ORDER BY d.created_at DESC, d.id DESC`
  );
  res.json(result.rows);
});

function setFlag(flagged) {
  return async (req, res) => {
    const result = await pool.query(
      'UPDATE delay_reports SET is_flagged = $1 WHERE id = $2 RETURNING id, route_id, is_flagged',
      [flagged, req.params.id]
    );
    respond(res, result, 'report', flagged ? 'Report flagged.' : 'Report unflagged.');
  };
}
router.patch('/reports/:id/flag', setFlag(true));
router.patch('/reports/:id/unflag', setFlag(false));

router.post('/safety-guides', async (req, res) => {
  if (!validFields(req.body, guideFields)) {
    return res.status(400).json({ message: 'Provide title, category and content only.' });
  }
  const problem = validateGuide(req.body);
  if (problem) return res.status(400).json({ message: problem });
  const { title, category, content } = req.body;
  const result = await pool.query(
    'INSERT INTO safety_guides (title, category, content) VALUES ($1, $2, $3) RETURNING *',
    [title.trim(), findCategory(category), content.trim()]
  );
  res.status(201).json({ message: 'Guide created.', guide: result.rows[0] });
});
router.patch('/safety-guides/:id', editRecord('safety_guides', 'guide', guideFields, validateGuide));
router.delete('/safety-guides/:id', async (req, res) => {
  const result = await pool.query('DELETE FROM safety_guides WHERE id = $1 RETURNING id', [req.params.id]);
  respond(res, result, 'guide', 'Guide deleted.');
});

router.use((error, req, res, next) => {
  if (error.code === '23505') {
    return res.status(409).json({ message: 'A guide with this title already exists in that category.' });
  }
  if (error.code === '23514') return res.status(400).json({ message: 'Invalid field values.' });
  next(error);
});

module.exports = router;
