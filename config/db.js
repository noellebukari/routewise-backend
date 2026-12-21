const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectionTimeoutMillis: 5000,
});

function logDatabaseError(error) {
  const messages = {
    '28P01': 'Password authentication failed.',
    '28000': 'Access denied by PostgreSQL.',
    '3D000': 'Database does not exist.',
    '53300': 'Too many database connections.',
    ECONNREFUSED: 'PostgreSQL refused the connection.',
    ENOTFOUND: 'Database host could not be resolved.',
    ETIMEDOUT: 'Database connection timed out.',
  };
  const code = /^[A-Z0-9_]{5,30}$/.test(error.code) ? error.code : 'UNKNOWN';
  // Raw PostgreSQL messages can contain connection details.
  console.error(`Database error [${code}] ${messages[code] || 'Database operation failed.'}`);
}

pool.on('error', logDatabaseError);

module.exports = { pool, logDatabaseError };
