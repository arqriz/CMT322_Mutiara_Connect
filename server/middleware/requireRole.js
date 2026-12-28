// Contract with the session code: after login, req.session.user = { id, name, email, role, authority }
// role is 'user', 'authority' or 'admin'. If Arif's session stores the user differently, change getUser() only.
function getUser(req) { return req.session && req.session.user ? req.session.user : null; }

function requireRole() {
  const roles = Array.prototype.slice.call(arguments);
  return function (req, res, next) {
    const user = getUser(req);
    if (!user) return res.status(401).json({ error: 'not_logged_in', message: 'Log in to continue.' });
    if (roles.length && roles.indexOf(user.role) === -1) return res.status(403).json({ error: 'forbidden', message: 'Your account cannot do this.' });
    next();
  };
}

module.exports = { requireRole, getUser };
