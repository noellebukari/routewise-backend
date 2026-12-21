// Local development only. Temporary content is briefly visible during this test.
require('dotenv').config({ quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { pool } = require('../config/db');

const accounts = [];
const title = 'Temporary guide ' + randomUUID();
const guideBody = { title, category: 'Boarding Safety', content: 'Temporary content' };
const routeBody = {
  origin: 'Temporary ' + randomUUID(), destination: 'Test stop', transit_mode: 'Bus',
  typical_fare: '7.50', travel_time: 30, peak_hour_note: 'Temporary test'
};
const anonymous = {};
const rows = async (sql, params) => (await pool.query(sql, params)).rows;

async function call(account, method, path, status, body) {
  const response = await fetch('http://localhost:3000/api/' + path, {
    method, headers: { cookie: account.cookie || '', 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  assert.equal(response.status, status, method + ' ' + path);
  const data = await response.json();
  assert.ok(!JSON.stringify(data).includes('"password_hash"'));
  if (status >= 400 || (path.startsWith('admin/') && method !== 'GET')) assert.ok(data.message?.trim());
  if (path === 'auth/login') account.cookie = response.headers.get('set-cookie').split(';')[0];
  return data;
}
const get = path => call(anonymous, 'GET', path, 200);

async function register() {
  const credentials = { email: randomUUID() + '@example.invalid', password: randomUUID() };
  const registration = { ...credentials, full_name: 'Temporary admin test' };
  await call(anonymous, 'POST', 'auth/register', 400, { ...registration, role: 'admin' });
  await call(anonymous, 'POST', 'auth/register', 201, registration);
  const [user] = await rows('SELECT id, role FROM users WHERE email=$1', [credentials.email]);
  accounts.push(user);
  user.credentials = credentials;
  assert.equal(user.role, 'commuter');
  await call(user, 'POST', 'auth/login', 200, credentials);
  return user;
}

async function run() {
  const admin = await register();
  const commuter = await register();
  const manage = (method, path, status = 200, body) => call(admin, method, 'admin/' + path, status, body);
  await manage('GET', 'routes', 403);
  // Only promote the random account created by this test.
  execFileSync(process.execPath, ['scripts/promote-admin.js', admin.credentials.email], { stdio: 'pipe' });
  assert.ok(Array.isArray(await manage('GET', 'routes')));
  await call(admin, 'POST', 'auth/logout', 200);
  await call(admin, 'POST', 'auth/login', 200, admin.credentials);
  assert.equal((await call(admin, 'GET', 'auth/me', 200)).user.role, 'admin');
  console.log('PASS public admin registration blocked, CLI promotion, live role check and admin login');

  const { route } = await call(commuter, 'POST', 'routes', 201, routeBody);
  const r = 'routes/' + route.id;
  assert.equal(route.status, 'pending');
  const routeRow = async () => (await rows('SELECT * FROM routes WHERE id=$1', [route.id]))[0];
  await manage('GET', 'routes?status=unknown', 400);
  await manage('PATCH', r, 400, { destination: route.origin });
  await manage('PATCH', r, 400, { typical_fare: -1 });
  await manage('PATCH', r, 400, { status: 'approved' });
  for (const [action, status] of [['', 'pending'], ['/reject', 'rejected'], ['/approve', 'approved']]) {
    if (action) assert.equal((await manage('PATCH', r + action)).route.status, status);
    assert.equal((await routeRow()).status, status);
    const list = await manage('GET', 'routes');
    const filtered = await manage('GET', 'routes?status=' + status);
    assert.deepEqual(filtered, list.filter(item => item.status === status));
    assert.ok(filtered.some(item => item.id === route.id));
    await call(anonymous, 'GET', r, status === 'approved' ? 200 : 404);
  }
  await manage('PATCH', r + '/reject');
  await manage('PATCH', r, 400, {});
  await call(anonymous, 'GET', r, 404);
  assert.ok(!(await get('routes')).some(item => item.id === route.id));
  await pool.query("UPDATE routes SET status='pending' WHERE id=$1 AND submitted_by=$2", [route.id, commuter.id]);
  await manage('PATCH', r + '/approve');
  assert.ok((await get('routes')).some(item => item.id === route.id));
  const before = await routeRow();
  const changes = { origin: 'Test A', destination: 'Test B', transit_mode: 'Tro-tro',
    typical_fare: '8.25', travel_time: 35, peak_hour_note: 'Temporary update' };
  const edited = (await manage('PATCH', r, 200, changes)).route;
  for (const field of Object.keys(changes)) assert.equal(edited[field], changes[field]);
  assert.deepEqual(edited, JSON.parse(JSON.stringify(await routeRow())));
  assert.ok(new Date(edited.updated_at) > before.updated_at);
  await manage('PATCH', r, 200, { typical_fare: '9.50' });
  const current = await get(r);
  assert.equal(current.typical_fare, '9.50');
  assert.equal(current.origin, changes.origin);
  console.log('PASS statuses, filters, approval, rejection, visibility, validation, edits, timestamp and fare');

  await call(commuter, 'POST', 'saved-routes/' + route.id, 201);
  const { report } = await call(commuter, 'POST', r + '/reports', 201,
    { report_type: 'Queue', description: 'Temporary moderation test' });
  const d = 'reports/' + report.id;
  const guide = (await manage('POST', 'safety-guides', 201, guideBody)).guide;
  const g = 'safety-guides/' + guide.id;
  assert.deepEqual(await get(g), guide);
  await manage('POST', 'safety-guides', 409, guideBody);
  const endpoints = [
    ['GET', 'routes'], ['PATCH', r + '/approve'], ['PATCH', r + '/reject'],
    ['PATCH', r, { travel_time: 50 }], ['DELETE', r], ['GET', 'reports'],
    ['PATCH', d + '/flag'], ['PATCH', d + '/unflag'],
    ['POST', 'safety-guides', guideBody], ['PATCH', g, { content: 'Blocked' }], ['DELETE', g]
  ];
  for (const [method, path, body] of endpoints) {
    await call(anonymous, method, 'admin/' + path, 401, body);
    await call(commuter, method, 'admin/' + path, 403, body);
    if (path.includes('/')) await manage(method, path.replace(/\/\d+/, '/invalid'), 400, body);
  }
  assert.deepEqual(await get(r), current);
  assert.deepEqual(await get(g), guide);
  console.log('PASS all 11 endpoints 401 and 403, invalid IDs 400');

  async function checkReport(flagged, visible, approved = true) {
    const [record] = await rows('SELECT is_flagged FROM delay_reports WHERE id=$1', [report.id]);
    assert.equal(record.is_flagged, flagged);
    const item = (await manage('GET', 'reports')).find(row => row.id === report.id);
    assert.equal(item.is_flagged, flagged);
    for (const key of ['origin', 'destination', 'transit_mode']) assert.equal(item[key], current[key]);
    assert.equal((await get('reports/recent')).some(row => row.id === report.id), visible);
    if (approved) {
      assert.equal((await get(r + '/reports')).some(row => row.id === report.id), visible);
    } else {
      await call(anonymous, 'GET', r + '/reports', 404);
    }
  }
  await checkReport(false, true);
  assert.equal((await manage('PATCH', d + '/flag')).report.is_flagged, true);
  await checkReport(true, false);
  assert.equal((await manage('PATCH', d + '/unflag')).report.is_flagged, false);
  await checkReport(false, true);
  await manage('PATCH', r + '/reject');
  await manage('PATCH', d + '/flag');
  await manage('PATCH', d + '/unflag');
  await checkReport(false, false, false);
  await manage('PATCH', r + '/approve');
  await pool.query("UPDATE delay_reports SET created_at=now()-interval '25 hours' WHERE id=$1 AND user_id=$2",
    [report.id, commuter.id]);
  await manage('PATCH', d + '/flag');
  await manage('PATCH', d + '/unflag');
  await checkReport(false, false);
  console.log('PASS report listing, flag, unflag, both feeds, rejected route and 25-hour expiration');

  for (const invalid of [{ category: 'Bad' }, { content: '  ' }, { title: '' }, { title: 'a'.repeat(121) }]) {
    await manage('POST', 'safety-guides', 400, { ...guideBody, ...invalid });
    await manage('PATCH', g, 400, invalid);
  }
  const updates = { title: title + ' edited', content: 'Updated test', category: 'Fares and Change' };
  const updated = (await manage('PATCH', g, 200, updates)).guide;
  assert.ok(updated.updated_at > guide.updated_at);
  assert.deepEqual(updated, { ...guide, ...updates, updated_at: updated.updated_at });
  assert.deepEqual(await get(g), updated);
  const guideRows = () => rows('SELECT * FROM safety_guides WHERE id=$1', [guide.id]);
  assert.deepEqual(JSON.parse(JSON.stringify(await guideRows())), [updated]);
  assert.equal((await manage('DELETE', g)).guide.id, guide.id);
  await call(anonymous, 'GET', g, 404);
  assert.deepEqual(await guideRows(), []);
  await manage('DELETE', g, 404);
  console.log('PASS guide creation, conflict, validation, edit, timestamp, deletion and public reads');

  const links = async () => (await rows(
    'SELECT (SELECT COUNT(*) FROM saved_routes WHERE route_id=$1)::int AS saves, ' +
    '(SELECT COUNT(*) FROM delay_reports WHERE route_id=$1)::int AS reports', [route.id]))[0];
  assert.deepEqual(await links(), { saves: 1, reports: 1 });
  assert.equal((await manage('DELETE', r)).route.id, route.id);
  assert.equal(await routeRow(), undefined);
  assert.deepEqual(await links(), { saves: 0, reports: 0 });
  await call(anonymous, 'GET', r, 404);
  await manage('PATCH', d + '/flag', 404);
  await manage('PATCH', r + '/approve', 404);
  console.log('PASS route deletion, both cascades, missing resource 404');
}

async function cleanup() {
  await pool.query('DELETE FROM safety_guides WHERE title IN ($1,$2)', [title, title + ' edited']);
  for (const user of accounts) {
    await pool.query("DELETE FROM user_sessions WHERE sess->>'userId'=$1", [String(user.id)]);
    await pool.query('DELETE FROM routes WHERE submitted_by=$1', [user.id]);
    const deleted = await pool.query('DELETE FROM users WHERE id=$1 AND email=$2', [user.id, user.credentials.email]);
    assert.equal(deleted.rowCount, 1);
  }
  console.log('Removed temporary accounts:', accounts.length);
}

run().finally(cleanup).catch(error => {
  console.error('FAIL', error.code || error.name, error.stack.split('\n').find(line => line.includes('admin.test.js:')));
  process.exitCode = 1;
}).finally(() => pool.end());
