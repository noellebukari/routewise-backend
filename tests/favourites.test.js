require('dotenv').config({ quiet: true });
const { pool } = require('../config/db');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const users = [];
const saved = 'saved-routes';

async function call(user, method, path, status, body) {
  const response = await fetch('http://localhost:3000/api/' + path, {
    method, headers: { cookie: user.cookie || '', 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  assert.equal(response.status, status);
  const cookie = response.headers.get('set-cookie');
  if (cookie) user.cookie = cookie.split(';')[0];
  const data = await response.json();
  if (status >= 400) assert.ok(data.message?.trim());
  return data;
}

async function login(user) {
  await call(user, 'POST', 'auth/login', 200, user.credentials);
  assert.equal((await call(user, 'GET', 'auth/me', 200)).user.id, user.id);
}

async function register() {
  const credentials = { email: randomUUID() + '@example.invalid', password: randomUUID() };
  await call({}, 'POST', 'auth/register', 201, { ...credentials, full_name: 'Favourites test' });
  const result = await pool.query('SELECT id FROM users WHERE email=$1', [credentials.email]);
  const user = { id: result.rows[0].id, credentials };
  users.push(user);
  await login(user);
  return user;
}

async function verify(user, expected) {
  assert.deepEqual(await call(user, 'GET', saved, 200), expected);
  const result = await pool.query(
    'SELECT route_id, saved_at FROM saved_routes WHERE user_id=$1 ORDER BY saved_at DESC, route_id DESC',
    [user.id]
  );
  assert.deepEqual(result.rows.map(r => [r.route_id, r.saved_at.toISOString()]),
    expected.map(r => [r.id, r.saved_at]));
}

async function save(user, route) {
  const data = await call(user, 'POST', saved + '/' + route.id, 201);
  assert.equal(data.route_id, route.id);
  assert.equal(data.message, 'Route saved.');
  return { ...route, saved_at: data.saved_at };
}

async function run() {
  const [first, second] = await call({}, 'GET', 'routes', 200);
  assert.ok(first && second);
  const path = saved + '/' + first.id;
  for (const method of ['GET', 'POST', 'DELETE']) {
    await call({}, method, method === 'GET' ? saved : path, 401);
  }
  console.log('PASS anonymous 401 for all three');
  const a = await register();
  const b = await register();
  await verify(a, []);
  console.log('PASS two accounts, login, empty list');
  for (const id of ['abc', '0', '-1', '1.5', '2147483648']) {
    for (const method of ['POST', 'DELETE']) await call(a, method, saved + '/' + id, 400);
  }
  assert.equal((await pool.query('SELECT id FROM routes WHERE id=2147483647')).rowCount, 0);
  await call(a, 'POST', saved + '/2147483647', 404);
  const { route } = await call(a, 'POST', 'routes', 201, {
    origin: 'Test origin', destination: 'Test stop', transit_mode: 'Bus',
    travel_time: 10, typical_fare: '2.00', peak_hour_note: 'Temporary test'
  });
  assert.equal(route.status, 'pending');
  await call(a, 'POST', saved + '/' + route.id, 404);
  await verify(a, []);
  console.log('PASS invalid IDs 400, missing and pending 404, zero saves');
  const one = await save(a, first);
  await verify(a, [one]);
  await call(a, 'POST', path, 409);
  await verify(a, [one]);
  console.log('PASS save 201, complete details 200, duplicate 409, one row');
  await verify(b, []);
  assert.deepEqual(await call(b, 'GET', saved + '?user_id=' + a.id, 200), []);
  await call(b, 'DELETE', path + '?user_id=' + a.id, 404);
  await verify(a, [one]);
  const shared = await save(b, first);
  const two = await save(a, second);
  await verify(a, [two, one]);
  await verify(b, [shared]);
  console.log('PASS privacy, independent saves, newest first');
  await call(a, 'POST', 'auth/logout', 200);
  await call(a, 'GET', saved, 401);
  await login(a);
  await verify(a, [two, one]);
  console.log('PASS logout login persistence');
  const removed = await call(a, 'DELETE', path, 200);
  assert.equal(removed.message, 'Route removed from favourites.');
  await verify(a, [two]);
  await verify(b, [shared]);
  await call(a, 'DELETE', path, 404);
  assert.deepEqual(await call({}, 'GET', 'routes/' + first.id, 200), first);
  assert.equal((await pool.query('SELECT id FROM routes WHERE id=$1', [first.id])).rowCount, 1);
  console.log('PASS removal 200, repeat 404, original and second save intact');
  // Simulate an existing favourite losing approval without publishing a test route.
  await pool.query('INSERT INTO saved_routes (user_id, route_id) VALUES ($1,$2)', [b.id, route.id]);
  assert.deepEqual(await call(b, 'GET', saved, 200), [shared]);
  const changed = await pool.query("UPDATE routes SET status='rejected' WHERE id=$1 AND submitted_by=$2", [route.id, a.id]);
  assert.equal(changed.rowCount, 1);
  await call(a, 'POST', saved + '/' + route.id, 404);
  assert.deepEqual(await call(b, 'GET', saved, 200), [shared]);
  await pool.query('DELETE FROM routes WHERE id=$1 AND submitted_by=$2', [route.id, a.id]);
  await verify(b, [shared]);
  console.log('PASS pending and rejected hidden, rejected 404, route cascade');
}

async function cleanup() {
  for (const user of users) {
    await pool.query("DELETE FROM user_sessions WHERE sess->>'userId'=$1", [String(user.id)]);
    await pool.query('DELETE FROM routes WHERE submitted_by=$1', [user.id]);
    const deleted = await pool.query('DELETE FROM users WHERE id=$1 AND email=$2', [user.id, user.credentials.email]);
    assert.equal(deleted.rowCount, 1);
    assert.equal((await pool.query('SELECT 1 FROM saved_routes WHERE user_id=$1', [user.id])).rowCount, 0);
  }
  console.log('Cleanup verified for', users.length, 'temporary accounts');
}

run().finally(cleanup).catch(error => {
  console.error('FAIL', error.code || error.name, error.stack.split('\n').find(line => line.includes('favourites.test.js:')));
  process.exitCode = 1;
}).finally(() => pool.end());
