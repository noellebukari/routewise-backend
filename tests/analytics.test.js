// Run against the local development server while no other tests are changing counts.
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { pool } = require('../config/db');
const endpoint = 'admin/analytics';
const accounts = [];

async function call(account, method, path, status, body) {
  const response = await fetch('http://localhost:3000/api/' + path, {
    method, headers: { cookie: account.cookie || '', 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  assert.equal(response.status, status, path);
  const data = await response.json();
  if (status >= 400) assert.ok(data.message?.trim());
  if (path === 'auth/login') account.cookie = response.headers.get('set-cookie').split(';')[0];
  return data;
}

async function register() {
  const credentials = { email: randomUUID() + '@example.invalid', password: randomUUID() };
  await call({}, 'POST', 'auth/register', 201, { ...credentials, full_name: 'Analytics test' });
  const result = await pool.query('SELECT id FROM users WHERE email=$1', [credentials.email]);
  const account = { id: result.rows[0].id, credentials };
  accounts.push(account);
  return account;
}

// Independent counts for comparison with the endpoint's grouped calculations.
async function databaseCounts() {
  const result = await pool.query(`
    SELECT (SELECT count(id) FROM routes)::int AS total_routes,
           (SELECT count(id) FROM routes WHERE status='approved')::int AS approved_routes,
           (SELECT count(id) FROM routes WHERE status='pending')::int AS pending_routes,
           (SELECT count(id) FROM routes WHERE status='rejected')::int AS rejected_routes,
           (SELECT count(id) FROM delay_reports)::int AS total_delay_reports,
           (SELECT count(id) FROM delay_reports WHERE is_flagged=true)::int AS flagged_reports,
           (SELECT count(DISTINCT id) FROM users WHERE role='commuter'
              AND last_login >= now() - interval '30 days' AND last_login <= now())::int AS active_commuters
  `);
  return result.rows[0];
}

async function run(baseline) {
  await call({}, 'GET', endpoint, 401);
  const admin = await register();
  const commuter = await register();
  await pool.query("UPDATE users SET role='admin' WHERE id=$1 AND email=$2", [admin.id, admin.credentials.email]);
  await call(admin, 'POST', 'auth/login', 200, admin.credentials);
  const expected = { ...baseline };
  async function check(label) {
    const stats = await call(admin, 'GET', endpoint, 200);
    assert.deepEqual(stats, await databaseCounts());
    assert.deepEqual(stats, expected);
    assert.ok(Object.values(stats).every(n => Number.isSafeInteger(n) && n >= 0));
    console.log('PASS', label, JSON.stringify(stats));
  }
  await check('admin and never-logged-in commuter excluded');
  await call(commuter, 'POST', 'auth/login', 200, commuter.credentials);
  await call(commuter, 'GET', endpoint, 403);
  expected.active_commuters++;
  await check('401 anonymous, 403 commuter, 200 admin, active login');
  await call(commuter, 'POST', 'auth/login', 200, commuter.credentials);
  await check('repeat login counted once');
  for (const days of [31, 29]) {
    await pool.query("UPDATE users SET last_login=now()-$1::int * interval '1 day' WHERE id=$2", [days, commuter.id]);
    expected.active_commuters = baseline.active_commuters + (days === 29 ? 1 : 0);
    await check('login age ' + days + ' days');
  }

  const { route } = await call(commuter, 'POST', 'routes', 201, {
    origin: 'Temporary analytics test', destination: 'Test stop', transit_mode: 'Bus',
    typical_fare: '3.50', travel_time: 15, peak_hour_note: 'Temporary test'
  });
  const path = 'routes/' + route.id;
  expected.total_routes++;
  expected.pending_routes++;
  await check('pending');
  await call(admin, 'PATCH', 'admin/' + path + '/approve', 200);
  expected.pending_routes--;
  expected.approved_routes++;
  await check('approved');

  const { report } = await call(commuter, 'POST', path + '/reports', 201,
    { report_type: 'Traffic', description: 'Temporary analytics test' });
  expected.total_delay_reports++;
  await check('report submitted');
  await pool.query("UPDATE delay_reports SET created_at=now()-interval '45 days' WHERE id=$1 AND user_id=$2",
    [report.id, commuter.id]);
  await call(commuter, 'POST', path + '/reports', 201, { report_type: 'Queue', description: 'Second test' });
  expected.total_delay_reports++;
  await check('old and new reports on one route');
  const moderation = 'admin/reports/' + report.id;
  await call(admin, 'PATCH', moderation + '/flag', 200);
  expected.flagged_reports++;
  await check('old report flagged');
  await call(admin, 'PATCH', moderation + '/unflag', 200);
  expected.flagged_reports--;
  await check('unflagged');
  await call(admin, 'PATCH', 'admin/' + path + '/reject', 200);
  expected.approved_routes--;
  expected.rejected_routes++;
  await check('rejected, reports retained');
}

async function cleanup() {
  for (const account of accounts) {
    await pool.query("DELETE FROM user_sessions WHERE sess->>'userId'=$1", [String(account.id)]);
    await pool.query('DELETE FROM routes WHERE submitted_by=$1', [account.id]);
    const deleted = await pool.query('DELETE FROM users WHERE id=$1 AND email=$2',
      [account.id, account.credentials.email]);
    assert.equal(deleted.rowCount, 1);
  }
}

async function main() {
  const baseline = await databaseCounts();
  try {
    await run(baseline);
  } finally {
    await cleanup();
    assert.deepEqual(await databaseCounts(), baseline);
    console.log('PASS cleanup and baseline restored');
  }
}

main().catch(error => {
  console.error('FAIL', error.code || error.name, error.stack.split('\n').find(line => line.includes('analytics.test.js:')));
  process.exitCode = 1;
}).finally(() => pool.end());
