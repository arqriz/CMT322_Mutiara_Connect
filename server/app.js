// Express app. Serves the static front end and the JSON API.
// Lines marked STAND-IN are replaced when Arif's session, auth and CSRF code is merged.
const express = require('express');
const session = require('express-session');
const path = require('path');
const forceHttps = require('./middleware/forceHttps');
const complaintRoutes = require('./routes/complaintRoutes');
const { csrfRoute, csrfGuard } = require('./stub-auth/csrf');   // STAND-IN
const authRoutes = require('./stub-auth/authRoutes');           // STAND-IN

const SITE_ROOT = path.join(__dirname, '..');
const isProd = process.env.NODE_ENV === 'production';

if (isProd && !process.env.SESSION_SECRET) throw new Error('Set SESSION_SECRET before starting in production.');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);          // Render and Railway sit behind a proxy; needed for Secure cookies
app.use(forceHttps);
app.use(express.json({ limit: '20kb' }));

app.use(session({                   // STAND-IN (Arif owns session settings)
  name: 'mc.sid',
  secret: process.env.SESSION_SECRET || 'dev-only-secret',
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: { httpOnly: true, secure: isProd, sameSite: 'lax', maxAge: 30 * 60 * 1000 }
}));

app.use(function (req, res, next) { res.set('X-Content-Type-Options', 'nosniff'); next(); });

app.get('/api/csrf-token', csrfRoute);
app.use('/api', csrfGuard);
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api', function (req, res) { res.status(404).json({ error: 'not_found', message: 'Unknown API route.' }); });

// Static front end: only the public folders and top-level .html pages. server/ and .git stay private.
['css', 'js', 'images', 'fonts'].forEach(function (d) { app.use('/' + d, express.static(path.join(SITE_ROOT, d), { maxAge: isProd ? '1h' : 0 })); });
app.get('/', function (req, res) { res.sendFile(path.join(SITE_ROOT, 'index.html')); });
app.get(/^\/[a-z0-9-]+\.html$/, function (req, res) {
  res.sendFile(path.join(SITE_ROOT, req.path.slice(1)), function (err) { if (err) res.status(404).send('Page not found'); });
});

// Last-resort error handler: log the detail on the server, send nothing sensitive to the browser.
app.use(function (err, req, res, next) {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'server_error', message: 'Something went wrong on our side. Please try again.' });
});

module.exports = app;
