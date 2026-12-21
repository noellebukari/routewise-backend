const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const { modes, validateRoute } = require('../utils/routeValidation');
const approvedRoutes = `SELECT id, origin, destination, transit_mode, typical_fare,
  travel_time, peak_hour_note, status, created_at, updated_at
  FROM routes WHERE status = 'approved'`;

router.post('/', requireAuth, express.json(), async (req, res) => {
  const problem = validateRoute(req.body);
  if (problem) return res.status(400).json({ message: problem });

  const { origin, destination, transit_mode, typical_fare, travel_time, peak_hour_note } = req.body;
  // The database sets status to pending. Only the session identifies the contributor.
  const result = await pool.query(
    `INSERT INTO routes (origin, destination, transit_mode, typical_fare, travel_time, peak_hour_note, submitted_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [origin.trim(), destination.trim(), transit_mode.trim(), String(typical_fare).trim(),
      Number(travel_time), peak_hour_note.trim(), req.user.id]
  );
  res.status(201).json({ message: 'Route submitted for review.', route: result.rows[0] });
});

router.get('/', async (req, res) => {
  const query = req.query;
  const filters = {};
  for (const key of ['origin', 'destination', 'transit_mode', 'min_fare', 'max_fare']) {
    const value = query[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || !value.trim() || value.includes('\0')) {
      return res.status(400).json({ message: `Provide one non-empty value for ${key}.` });
    }
    filters[key] = value.trim();
  }

  const { origin, destination, transit_mode, min_fare, max_fare } = filters;
  if (transit_mode && !modes.includes(transit_mode)) {
    return res.status(400).json({ message: 'Choose Tro-tro, Shared Taxi or Bus.' });
  }
  for (const key of ['min_fare', 'max_fare']) {
    const fare = filters[key];
    if (fare !== undefined && (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(fare) || !Number.isFinite(Number(fare)))) {
      return res.status(400).json({ message: `${key} must be a non-negative number.` });
    }
  }
  if (min_fare !== undefined && max_fare !== undefined && Number(min_fare) > Number(max_fare)) {
    return res.status(400).json({ message: 'min_fare cannot be greater than max_fare.' });
  }

  // Start with approved routes. Each supplied value gets its own SQL placeholder.
  let sql = approvedRoutes;
  const values = [];
  function parameter(value) {
    values.push(value);
    return '$' + values.length;
  }

  // strpos searches for literal text, including characters such as % and _.
  if (origin) sql += ` AND strpos(lower(origin), lower(${parameter(origin)})) > 0`;
  if (destination) sql += ` AND strpos(lower(destination), lower(${parameter(destination)})) > 0`;
  if (transit_mode) sql += ` AND transit_mode = ${parameter(transit_mode)}`;
  if (min_fare !== undefined) sql += ` AND typical_fare >= ${parameter(min_fare)}`;
  if (max_fare !== undefined) sql += ` AND typical_fare <= ${parameter(max_fare)}`;

  const result = await pool.query(sql + ' ORDER BY id', values);
  res.json(result.rows);
});

router.get('/:id', async (req, res) => {
  const id = req.params.id;
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    return res.status(404).json({ message: 'Route not found.' });
  }
  const result = await pool.query(approvedRoutes + ' AND id = $1', [id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Route not found.' });
  res.json(result.rows[0]);
});

module.exports = router;
