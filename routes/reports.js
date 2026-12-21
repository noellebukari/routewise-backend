const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const allowedFields = ['report_type', 'description', 'estimated_delay'];
const reportPath = '/routes/:routeId/reports';

router.param('routeId', (req, res, next, id) => {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    return res.status(400).json({ message: 'Enter a valid positive route ID.' });
  }
  next();
});

function validateReport(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Send a JSON object.';
  if (Object.keys(body).some(key => !allowedFields.includes(key))) {
    return 'Only report_type, description and estimated_delay are accepted.';
  }
  const { report_type, description, estimated_delay } = body;
  if (typeof report_type !== 'string' || !['Traffic', 'Queue', 'Delay'].includes(report_type.trim())) {
    return 'Choose Traffic, Queue or Delay.';
  }
  if (typeof description !== 'string' || !description.trim() || description.includes('\0') ||
      [...description.trim()].length > 500) {
    return 'Enter a description of 1 to 500 characters.';
  }
  if (estimated_delay != null && (!Number.isInteger(estimated_delay) ||
      estimated_delay < 1 || estimated_delay > 2147483647)) {
    return 'Estimated delay must be a positive whole number of minutes.';
  }
}

router.post(reportPath, requireAuth, express.json(), async (req, res) => {
  const problem = validateReport(req.body);
  if (problem) return res.status(400).json({ message: problem });

  const { report_type, estimated_delay, description } = req.body;
  const result = await pool.query(
    `INSERT INTO delay_reports (route_id, user_id, report_type, estimated_delay, description)
     SELECT id, $2, $3, $4, $5 FROM routes WHERE id = $1 AND status = 'approved' FOR SHARE
     RETURNING id, route_id, report_type, estimated_delay, description, created_at`,
    [req.params.routeId, req.user.id, report_type.trim(), estimated_delay ?? null, description.trim()]
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Route not found.' });
  res.status(201).json({ message: 'Report submitted.', report: result.rows[0] });
});

const publicFields = 'd.id, d.route_id, d.report_type, d.description, d.estimated_delay, d.created_at';
const visible = `NOT d.is_flagged AND d.created_at BETWEEN CURRENT_TIMESTAMP - INTERVAL '24 hours'
                 AND CURRENT_TIMESTAMP`;

router.get(reportPath, async (req, res) => {
  // LEFT JOIN keeps an approved route with no visible reports distinct from a missing route.
  const result = await pool.query(
    `SELECT ${publicFields} FROM routes r
     LEFT JOIN delay_reports d ON d.route_id = r.id AND ${visible}
     WHERE r.id = $1 AND r.status = 'approved'
     ORDER BY d.created_at DESC, d.id DESC`,
    [req.params.routeId]
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Route not found.' });
  res.json(result.rows[0].id === null ? [] : result.rows);
});

router.get('/reports/recent', async (req, res) => {
  const result = await pool.query(
    `SELECT ${publicFields}, r.origin, r.destination, r.transit_mode
     FROM delay_reports d JOIN routes r ON r.id = d.route_id
     WHERE r.status = 'approved' AND ${visible}
     ORDER BY d.created_at DESC, d.id DESC LIMIT 20`
  );
  res.json(result.rows);
});

module.exports = router;
