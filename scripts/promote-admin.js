require('dotenv').config({ quiet: true });
const { pool, logDatabaseError } = require('../config/db');
const validateEmail = require('../utils/validateEmail');

async function promote() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (process.argv.length !== 3 || validateEmail(email)) {
    console.error('Usage: node scripts/promote-admin.js "account@example.com"');
    process.exitCode = 1;
    return;
  }
  const result = await pool.query(
    "UPDATE users SET role = 'admin' WHERE email = $1 AND role = 'commuter' RETURNING id",
    [email]
  );
  if (result.rowCount) {
    console.log('Account promoted to admin.');
    return;
  }
  const existing = await pool.query('SELECT role FROM users WHERE email = $1', [email]);
  if (existing.rows[0]?.role === 'admin') return console.log('Account is already an admin.');
  console.error('No matching commuter account found.');
  process.exitCode = 1;
}

promote().catch(error => {
  logDatabaseError(error);
  process.exitCode = 1;
}).finally(() => pool.end());
