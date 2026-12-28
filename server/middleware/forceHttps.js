// On Render or Railway the platform terminates TLS and forwards the original scheme in X-Forwarded-Proto.
// In production: redirect plain HTTP to HTTPS and tell browsers to keep using HTTPS (HSTS).
module.exports = function forceHttps(req, res, next) {
  if (process.env.NODE_ENV !== 'production') return next();
  if (req.headers['x-forwarded-proto'] !== 'https') return res.redirect(301, 'https://' + req.headers.host + req.originalUrl);
  res.set('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  next();
};
