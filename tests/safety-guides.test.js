// Run against the local development server. Temporary guides are briefly visible.
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { pool } = require('../config/db');
const base = 'http://localhost:3000/api/safety-guides';
const categories = ['Boarding Safety', 'Personal Belongings', 'Fares and Change',
  'First-Time Riders', 'Commuter Etiquette'];

async function get(path, status = 200) {
  const response = await fetch(base + path);
  assert.equal(response.status, status, path);
  const data = await response.json();
  if (status >= 400) assert.ok(data.message?.trim());
  return data;
}

async function readGuides() {
  const result = await pool.query('SELECT * FROM safety_guides ORDER BY id');
  // Convert PostgreSQL timestamps to the same ISO strings used by Express.
  return JSON.parse(JSON.stringify(result.rows));
}

async function checkDirectory(guides) {
  // The database allows a title to appear in different categories.
  const keys = guides.map(g => JSON.stringify([g.category, g.title]));
  assert.equal(new Set(keys).size, guides.length);
  assert.ok(guides.every(g => categories.includes(g.category)));
  assert.ok(guides.every(g => g.title.trim() && g.content.trim() && g.created_at && g.updated_at));
  assert.deepEqual(await get(''), guides);
  console.log('PASS public GET 200, database matches:', guides.length);

  for (const name of categories) {
    const expected = guides.filter(g => g.category === name);
    for (const filter of [name, ' ' + name.toUpperCase() + ' ', name.toLowerCase()]) {
      assert.deepEqual(await get('?category=' + encodeURIComponent(filter)), expected);
    }
    console.log('PASS', name, expected.length, 'matches, original/upper/lower case');
  }
}

async function run() {
  const original = await readGuides();
  await checkDirectory(original);

  // Guarantee positive matches even on an empty database. Track only this run's IDs.
  const title = 'Temporary safety test ' + randomUUID();
  const editedTitle = title + ' edited';
  const inserted = await pool.query(
    `INSERT INTO safety_guides (category, title, content)
     SELECT category, $1, 'Temporary guide for ' || category
     FROM unnest($2::text[]) AS categories(category) RETURNING id, category`,
    [title, categories]
  );
  const ids = inserted.rows.map(row => row.id);
  let missing;
  try {
    assert.equal(ids.length, categories.length);
    const guides = await readGuides();
    for (const category of categories) {
      assert.ok(guides.some(g => ids.includes(g.id) && g.category === category && g.title === title));
    }
    await checkDirectory(guides);
    for (const guide of guides) assert.deepEqual(await get('/' + guide.id), guide);
    console.log('PASS all individual guides 200');

    missing = inserted.rows.find(row => row.category === categories[0]).id;
    const changed = await pool.query(
      `UPDATE safety_guides SET title=$1, category=$2, content=$3
       WHERE id=$4 AND title=$5 RETURNING *`,
      [editedTitle, categories[1], 'Updated test content', missing, title]
    );
    assert.equal(changed.rowCount, 1);
    assert.deepEqual(await get('/' + missing), JSON.parse(JSON.stringify(changed.rows[0])));
    await checkDirectory(await readGuides());
    console.log('PASS edited guide moved between categories');
  } finally {
    const deleted = await pool.query(
      'DELETE FROM safety_guides WHERE id = ANY($1::int[]) AND title IN ($2, $3)',
      [ids, title, editedTitle]
    );
    assert.equal(deleted.rowCount, ids.length);
  }
  assert.deepEqual(await readGuides(), original);
  await checkDirectory(original);
  console.log('PASS cleanup and original data preserved');
  for (const id of ['abc', '-1', '0', '1.5', '2147483648']) await get('/' + id, 400);
  assert.deepEqual(await get('/' + missing, 404), { message: 'Safety guide not found.' });
  console.log('PASS five invalid IDs 400 and missing ID 404');
  for (const filter of ['Other', '', '+', 'Boarding', 'Boarding+Safety&category=Personal+Belongings']) {
    await get('?category=' + filter, 400);
  }
  console.log('PASS five invalid category requests 400');
}

run().catch(error => {
  console.error('FAIL', error.code || error.name, error.stack.split('\n').find(line => line.includes('safety-guides.test.js:')));
  process.exitCode = 1;
}).finally(() => pool.end());
