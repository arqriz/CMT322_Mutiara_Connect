// STAND-IN for Arif's CSRF protection. Replace with his version; the front end only needs:
//   GET  /api/csrf-token  ->  { "token": "..." }
//   every POST/PUT/PATCH/DELETE to /api sends the header  X-CSRF-Token: <token>
const crypto = require('crypto');

function issue(req) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  return req.session.csrf;
}

function csrfRoute(req, res) { res.json({ token: issue(req) }); }

function csrfGuard(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const sent = String(req.get('x-csrf-token') || '');
  const want = String(req.session && req.session.csrf || '');
  const ok = want && sent.length === want.length && crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(want));
  if (!ok) return res.status(403).json({ error: 'csrf', message: 'Your session has expired. Refresh the page and try again.' });
  next();
}

module.exports = { csrfRoute, csrfGuard, issue };
