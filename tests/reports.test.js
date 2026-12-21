// Run against the local development server. Temporary reports are visible during this test.
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { pool } = require('../config/db');

const credentials = { email: randomUUID() + '@example.invalid', password: randomUUID() };
const path = id => 'routes/' + id + '/reports';
const recent = 'reports/recent';
let cookie = '';
let userId;

async function request(endpoint, status, body, authenticated = false) {
  const response = await fetch('http://localhost:3000/api/' + endpoint, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', cookie: authenticated ? cookie : '' },
    body: JSON.stringify(body)
  });
  assert.equal(response.status, status, endpoint);
  const data = await response.json();
  if (status >= 400) assert.ok(data.message?.trim());
  if (endpoint === 'auth/login') cookie = response.headers.get('set-cookie').split(';')[0];
  return data;
}

async function createRoute(status) {
  const result = await pool.query(
    `INSERT INTO routes (origin, destination, transit_mode, typical_fare, travel_time,
                         peak_hour_note, submitted_by, status)
     VALUES ($1, 'Test stop', 'Bus', 1, 10, 'Temporary test', $2, $3) RETURNING id`,
    ['Test ' + randomUUID(), userId, status]
  );
  return result.rows[0].id;
}

async function run() {
  await request('auth/register', 201, { ...credentials, full_name: 'Reports test' });
  userId = (await pool.query('SELECT id FROM users WHERE email=$1', [credentials.email])).rows[0].id;
  await request('auth/login', 200, credentials);
  const first = await createRoute('approved');
  const second = await createRoute('approved');
  const pending = await createRoute('pending');
  const rejected = await createRoute('rejected');
  const valid = { report_type: 'Traffic', description: 'Temporary test', estimated_delay: 15 };
  assert.deepEqual(await request(path(first), 200), []);
  await request(path(first), 401, valid);
  console.log('PASS empty array 200, anonymous submission 401');
  for (const id of ['abc', 0, -1, 1.5, 2147483648]) {
    await request(path(id), 400);
    await request(path(id), 400, valid, true);
  }
  assert.equal((await pool.query('SELECT id FROM routes WHERE id=2147483647')).rowCount, 0);
  for (const id of [2147483647, pending, rejected]) {
    await request(path(id), 404);
    await request(path(id), 404, valid, true);
  }
  console.log('PASS invalid IDs 400, missing/pending/rejected GET and POST 404');
  for (const change of [{ report_type: 'Other' }, { description: '' }, { description: '   ' },
    { description: 'x'.repeat(501) }, { is_flagged: true }, { is_flagged: false },
    { user_id: userId }, { created_at: new Date() }]) {
    await request(path(first), 400, { ...valid, ...change }, true);
  }
  for (const estimated_delay of [0, -1, 1.2, 'abc', true, 2147483648]) {
    await request(path(first), 400, { ...valid, estimated_delay }, true);
  }
  const records = () => pool.query('SELECT * FROM delay_reports WHERE user_id=$1 ORDER BY id', [userId]);
  assert.equal((await records()).rowCount, 0);
  console.log('PASS type, description, delay, flag, identity and timestamp validation 400; zero inserts');

  const start = (await pool.query('SELECT now() AS at')).rows[0].at;
  const submissions = [
    [first, valid],
    [second, { report_type: 'Queue', description: 'Temporary queue' }],
    [first, { report_type: 'Delay', description: 'x'.repeat(500), estimated_delay: 5 }]
  ];
  const reports = [];
  for (const [id, body] of submissions) {
    const { report, message } = await request(path(id), 201, body, true);
    assert.equal(message, 'Report submitted.');
    assert.deepEqual(report, { ...body, route_id: id, id: report.id, created_at: report.created_at,
      estimated_delay: body.estimated_delay ?? null });
    reports.push(report);
  }
  const end = (await pool.query('SELECT now() AS at')).rows[0].at;
  const stored = (await records()).rows;
  assert.equal(stored.length, 3);
  stored.forEach((row, index) => {
    assert.ok(row.created_at >= start && row.created_at <= end);
    assert.deepEqual(JSON.parse(JSON.stringify(row)), { ...reports[index], user_id: userId, is_flagged: false });
  });
  console.log('PASS three types 201, omitted delay, 500 characters, database timestamps, ownership and persistence');

  // Add controlled visibility cases without changing existing routes or reports.
  await pool.query(
    `INSERT INTO delay_reports (user_id, route_id, report_type, description, created_at, is_flagged)
     VALUES ($1,$2,'Traffic','Old',now()-interval '25 hours',false),
            ($1,$2,'Queue','Flagged',now(),true),
            ($1,$3,'Delay','Pending',now(),false),
            ($1,$4,'Delay','Rejected',now(),false)`, [userId, first, pending, rejected]
  );
  assert.deepEqual(await request(path(first), 200), [reports[2], reports[0]]);
  assert.deepEqual(await request(path(second), 200), [reports[1]]);
  const initial = await request(recent, 200);
  const ids = [first, second, pending, rejected];
  assert.deepEqual(initial.filter(r => ids.includes(r.route_id)).map(r => r.id), reports.map(r => r.id).reverse());
  console.log('PASS public route details, newest first, old/flagged/unapproved excluded across feeds');

  await pool.query(
    `INSERT INTO delay_reports (user_id, route_id, report_type, description, created_at)
     SELECT $1,$2,'Delay','Temporary limit test',now()-n*interval '1 minute'
     FROM generate_series(1,22) AS n`, [userId, second]
  );
  const expected = await pool.query(
    `SELECT d.id, d.route_id, d.description, d.report_type, d.estimated_delay, d.created_at,
            r.origin, r.destination, r.transit_mode
     FROM delay_reports d JOIN routes r ON r.id=d.route_id
     WHERE r.status='approved' AND NOT d.is_flagged AND d.created_at BETWEEN now()-interval '24 hours' AND now()
     ORDER BY d.created_at DESC, d.id DESC LIMIT 20`
  );
  const feed = await request(recent, 200);
  assert.equal(feed.length, 20);
  assert.deepEqual(feed, JSON.parse(JSON.stringify(expected.rows)));
  assert.ok(feed.every((r, i) => !i || r.created_at <= feed[i-1].created_at));
  assert.equal((await request(path(second), 200)).length, 23);
  console.log('PASS newest 20 across routes, public fields only, route feed retains all 23');
}

async function cleanup() {
  if (!userId) return;
  await pool.query("DELETE FROM user_sessions WHERE sess->>'userId'=$1", [String(userId)]);
  await pool.query('DELETE FROM routes WHERE submitted_by=$1', [userId]);
  const deleted = await pool.query('DELETE FROM users WHERE id=$1 AND email=$2', [userId, credentials.email]);
  assert.equal(deleted.rowCount, 1);
  for (const sql of ['SELECT 1 FROM delay_reports WHERE user_id=$1', 'SELECT 1 FROM routes WHERE submitted_by=$1']) {
    assert.equal((await pool.query(sql, [userId])).rowCount, 0);
  }
  console.log('PASS temporary account, routes and reports removed');
}

run().finally(cleanup).catch(error => {
  console.error('FAIL', error.code || error.name, error.stack.split('\n').find(line => line.includes('reports.test.js:')));
  process.exitCode = 1;
}).finally(() => pool.end());
