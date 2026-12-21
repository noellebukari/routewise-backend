// Run from the project root with the local server already running.
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const express = require('express');
const { pool } = require('../config/db');

let base = 'http://localhost:3000/api/';
let cookie = '';

async function request(path, status, body) {
  const response = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  assert.equal(response.status, status);
  const data = await response.json();
  if (status >= 400) assert.ok(typeof data.message === 'string' && data.message.trim());
  const set = response.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return data;
}

async function liveTests(db) {
  const result = await db.query("SELECT * FROM routes WHERE status='approved' ORDER BY id");
  const rows = JSON.parse(JSON.stringify(result.rows));
  for (const row of rows) delete row.submitted_by;
  assert.ok(rows.length > 0, 'Demo routes required');
  assert.equal((await request('health', 200)).message, 'Database connection successful.');
  console.log('PASS health 200');
  const searches = [
    '', 'origin=Circle', 'destination=Legon', 'origin=cIrClE', 'destination=ego',
    'origin=+Cir+', 'transit_mode=Tro-tro', 'transit_mode=Shared+Taxi', 'transit_mode=Bus',
    'min_fare=10', 'max_fare=8.50', 'min_fare=5&max_fare=15', 'min_fare=8.50&max_fare=8.50',
    'origin=Circle&destination=Legon&max_fare=10',
    'origin=Airport&destination=East+Legon', 'origin=East+Legon&destination=Airport',
    'origin=aiRP&destination=east+leg&transit_mode=Shared+Taxi&min_fare=12&max_fare=14',
    'origin=Kasoa&destination=Kaneshie', 'origin=Madina&destination=Legon',
    'origin=Cir&destination=Leg&transit_mode=Tro-tro&min_fare=8&max_fare=9',
    'origin=NoSuchPlaceXYZ', 'max_fare=0', 'origin=%25'
  ];
  for (const query of searches) {
    const f = Object.fromEntries(new URLSearchParams(query));
    const expected = rows.filter(row =>
      row.origin.toLowerCase().includes((f.origin || '').trim().toLowerCase()) &&
      row.destination.toLowerCase().includes((f.destination || '').trim().toLowerCase()) &&
      (!f.transit_mode || row.transit_mode === f.transit_mode) &&
      Number(row.typical_fare) >= Number(f.min_fare ?? 0) &&
      Number(row.typical_fare) <= Number(f.max_fare ?? Infinity)
    );
    assert.deepEqual(await request('routes?' + query, 200), expected);
    console.log('PASS', query || 'unfiltered', 200, expected.length);
  }
  for (const query of ['min_fare=15&max_fare=5', 'min_fare=-1', 'max_fare=abc',
    'transit_mode=Train', 'origin=+', 'min_fare=2&min_fare=3']) {
    await request('routes?' + query, 400);
    console.log('PASS', query, 400);
  }
  assert.deepEqual(await request('routes/' + rows[0].id, 200), rows[0]);
  await request('routes/0', 404);
  console.log('PASS detail 200 and invalid ID 404');
}

async function writeTests(db) {
  // Use one PostgreSQL connection with no access to public tables via unqualified names.
  await db.query('BEGIN');
  for (const table of ['users', 'user_sessions', 'routes']) {
    await db.query('CREATE TEMP TABLE ' + table + ' (LIKE public.' + table + ' INCLUDING ALL) ON COMMIT DROP');
  }
  await db.query('SET LOCAL search_path TO pg_temp');
  const originalQuery = pool.query;
  pool.query = db.query.bind(db);
  const app = express();
  const { sessionMiddleware } = require('../config/session');
  app.use('/api', sessionMiddleware);
  app.use('/api/auth', require('../routes/auth'));
  app.use('/api/routes', require('../routes/routes'));
  const server = app.listen(0, '127.0.0.1');
  try {
    await require('node:events').once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port + '/api/';
    cookie = '';
    const route = { origin: 'Circle', destination: 'Legon', transit_mode: 'Bus',
      travel_time: 40, typical_fare: '9.50', peak_hour_note: 'Temporary test' };
    await request('routes', 401, route);
    const login = { email: randomUUID() + '@example.invalid', password: randomUUID() };
    await request('auth/register', 201, { ...login, full_name: 'Temporary tester' });
    await request('auth/login', 200, login);
    const user = (await request('auth/me', 200)).user;
    assert.equal(user.email, login.email);
    await request('routes', 400, { ...route, status: 'approved' });
    await request('routes', 400, { ...route, typical_fare: -2 });
    assert.equal((await db.query('SELECT id FROM routes')).rowCount, 0);
    console.log('PASS anonymous 401, register 201, login and me 200, forbidden status and bad fare 400, zero inserts');
    const saved = (await request('routes', 201, route)).route;
    const stored = (await db.query('SELECT * FROM routes')).rows;
    assert.deepEqual(JSON.parse(JSON.stringify(stored)), [saved]);
    assert.equal(saved.status, 'pending');
    assert.equal(saved.submitted_by, user.id);
    for (const key of Object.keys(route)) assert.equal(saved[key], route[key]);
    console.log('PASS submission 201 and stored pending row');
    await request('auth/logout', 200, {});
    await request('auth/me', 401);
    assert.equal((await db.query('SELECT 1 FROM user_sessions')).rowCount, 0);
    assert.deepEqual(await request('routes', 200), []);
    assert.deepEqual(await request('routes?origin=Circle&destination=Legon&max_fare=10', 200), []);
    await request('routes/' + saved.id, 404);
    console.log('PASS logout 200, me 401, zero sessions, pending hidden 200/200/404');
  } finally {
    server.close();
    pool.query = originalQuery;
  }
}

async function main() {
  const db = await pool.connect();
  try {
    await liveTests(db);
    await writeTests(db);
    await db.query('ROLLBACK');
    assert.equal((await db.query("SELECT to_regclass('pg_temp.routes') AS temp")).rows[0].temp, null);
    console.log('PASS rollback');
  } finally {
    db.release(true);
  }
}

main().catch(error => {
  console.error('FAIL', error.code || error.name, error.stack.split('\n').find(line => line.includes('routes.test.js:')));
  process.exitCode = 1;
}).finally(() => pool.end());
