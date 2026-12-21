const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const { pool, logDatabaseError } = require('./db');

const secret = process.env.SESSION_SECRET;
if (!secret || secret.length < 32 || secret.startsWith('replace_with_')) {
  throw new Error('Set SESSION_SECRET to a strong random secret before starting the server.');
}

const cookieName = 'routewise.sid';
const cookieOptions = {
  path: '/',
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
};

const sessionMiddleware = session({
  name: cookieName,
  secret,
  store: new PgStore({
    pool,
    tableName: 'user_sessions',
    errorLog: (message, error) => logDatabaseError(error),
  }),
  resave: false,
  saveUninitialized: false,
  cookie: { ...cookieOptions, maxAge: 24 * 60 * 60 * 1000 },
});

module.exports = { sessionMiddleware, cookieName, cookieOptions };
