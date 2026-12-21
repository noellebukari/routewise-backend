const express = require('express');
const { pool } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

router.param('routeId', (req, res, next, id) => {
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    return res.status(400).json({ message: 'Enter a valid positive route ID.' });
  }
  next();
});

router.post('/:routeId', async (req, res) => {
  try {
    // Check approval and save in one statement. Lock the route until the insert finishes.
    const result = await pool.query(
      `INSERT INTO saved_routes (user_id, route_id)
       SELECT $1, id FROM routes WHERE id = $2 AND status = 'approved' FOR SHARE
       RETURNING route_id, saved_at`,
      [req.user.id, req.params.routeId]
    );
    if (!result.rowCount) return res.status(404).json({ message: 'Route not found.' });
    res.status(201).json({ message: 'Route saved.', ...result.rows[0] });
  } catch (error) {
    // The composite primary key also protects against simultaneous duplicate requests.
    if (error.code === '23505') return res.status(409).json({ message: 'Route already saved.' });
    throw error;
  }
});

router.get('/', async (req, res) => {
  const result = await pool.query(
    `SELECT r.id, r.origin, r.destination, r.transit_mode, r.typical_fare,
            r.travel_time, r.peak_hour_note, r.status, r.created_at, r.updated_at, s.saved_at
     FROM saved_routes s JOIN routes r ON r.id = s.route_id
     WHERE s.user_id = $1 AND r.status = 'approved'
     ORDER BY s.saved_at DESC, r.id DESC`,
    [req.user.id]
  );
  res.set('Cache-Control', 'no-store').json(result.rows);
});

router.delete('/:routeId', async (req, res) => {
  const result = await pool.query(
    'DELETE FROM saved_routes WHERE user_id = $1 AND route_id = $2',
    [req.user.id, req.params.routeId]
  );
  if (!result.rowCount) return res.status(404).json({ message: 'Saved route not found.' });
  res.json({ message: 'Route removed from favourites.' });
});

module.exports = router;
