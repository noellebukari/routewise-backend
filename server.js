const path = require('node:path');
const fs = require('node:fs');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const express = require('express');
const { pool, logDatabaseError } = require('./config/db');
const { sessionMiddleware } = require('./config/session');
const { allowPagesPublicReads } = require('./middleware/public-pages-cors');

const app = express();
const port = process.env.PORT || 3000;

// Render terminates HTTPS at its reverse proxy.
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.use('/api', allowPagesPublicReads, sessionMiddleware);
app.use('/api/admin', require('./routes/admin'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/routes', require('./routes/routes'));
app.use('/api/saved-routes', require('./routes/saved-routes'));
app.use('/api/safety-guides', require('./routes/safety-guides'));
app.use('/api', require('./routes/reports'));
app.use('/api', (error, req, res, next) => {
  if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Send valid JSON.' });
  if (error.type === 'entity.too.large') return res.status(413).json({ message: 'Request is too large.' });
  logDatabaseError(error);
  res.status(500).json({ message: 'Unable to complete the request. Please try again later.' });
});

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ message: 'Database connection successful.' });
  } catch (error) {
    const code = error?.code;
    const safeCode = typeof code === 'string' && /^[A-Z0-9_]{5,64}$/.test(code) ? code : 'UNKNOWN';
    console.error('DB health:', safeCode);
    res.status(503).json({ message: 'Database unavailable.' });
  }
});

// Render builds a static copy. Local development reads the live sibling checkout.
const onRender = process.env.RENDER === 'true';
const frontend = onRender
  ? path.join(__dirname, 'generated-frontend')
  : path.resolve(__dirname, '..', 'routewise_frontend');
if (fs.existsSync(path.join(frontend, 'index.html'))) {
  app.use(express.static(frontend));
} else if (onRender) {
  throw new Error('Frontend missing. Run npm run build before starting on Render.');
}

app.listen(port, () => {
  console.log(`RouteWise Commute is running at http://localhost:${port}`);
});
