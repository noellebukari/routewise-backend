const express = require('express');
const { pool } = require('../config/db');

const router = express.Router();
const { categories, findCategory } = require('../utils/guideValidation');
const selectGuides = 'SELECT id, title, category, content, created_at, updated_at FROM safety_guides';

router.get('/', async (req, res) => {
  const filter = req.query.category;
  const values = [];
  let sql = selectGuides;
  if (filter !== undefined) {
    const category = findCategory(filter);
    if (!category) {
      return res.status(400).json({ message: 'Choose one category from: ' + categories.join(', ') + '.' });
    }
    sql += ' WHERE category = $1';
    values.push(category);
  }
  const result = await pool.query(sql + ' ORDER BY id', values);
  res.json(result.rows);
});

router.get('/:id', async (req, res) => {
  const { id } = req.params;
  if (!/^[1-9]\d*$/.test(id) || Number(id) > 2147483647) {
    return res.status(400).json({ message: 'Enter a valid positive guide ID.' });
  }
  const result = await pool.query(selectGuides + ' WHERE id = $1', [id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Safety guide not found.' });
  res.json(result.rows[0]);
});

module.exports = router;
