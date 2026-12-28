// STAND-IN for Arif's login, logout and register backend, so the three pages can be built and tested now.
// Contract the front end relies on (keep these when swapping in the real one):
//   POST /api/auth/register { name, email, password }   -> 201 { user }        | 400 validation | 409 email taken
//   POST /api/auth/login    { email, password, staffRole? } -> 200 { user, csrfToken } | 401
//   POST /api/auth/logout                                -> 200 { ok: true }
//   GET  /api/auth/me                                    -> 200 { user } or { user: null }
//   user = { id, name, email, role: 'user'|'authority'|'admin', authority: 'contractor'|'police'|'government'|null }
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { issue } = require('./csrf');

const router = express.Router();
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function publicUser(u) { return { id: u.id, name: u.name, email: u.email, role: u.role, authority: u.authority || null }; }

router.post('/register', function (req, res, next) {
  try {
    const b = req.body || {};
    const name = String(b.name || '').trim(), email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
    const fields = {};
    if (name.length < 3 || name.length > 80) fields.name = 'Enter your full name.';
    if (!EMAIL.test(email) || email.length > 120) fields.email = 'Enter a valid email address.';
    if (pw.length < 8 || pw.length > 72) fields.password = 'Use a password of 8 to 72 characters.';
    if (Object.keys(fields).length) return res.status(400).json({ error: 'validation', message: 'Please fix the highlighted fields.', fields: fields });
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'email_taken', message: 'An account with this email already exists. Log in instead.' });
    const info = db.prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(name, email, bcrypt.hashSync(pw, 10), 'user', new Date().toISOString());
    res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid)) });
  } catch (e) { next(e); }
});

router.post('/login', function (req, res, next) {
  try {
    const b = req.body || {};
    const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    const ok = bcrypt.compareSync(pw, u ? u.password_hash : DUMMY_HASH) && u;
    // Staff sign-in: the chosen portal must match the account, otherwise the same generic error is shown.
    const staffOk = !b.staffRole || (u && (b.staffRole === 'admin' ? u.role === 'admin' : u.role === 'authority' && u.authority === b.staffRole));
    if (!ok || !staffOk) return res.status(401).json({ error: 'bad_login', message: 'Email or password is incorrect.' });
    req.session.regenerate(function (err) {            // new session id on login (blocks session fixation)
      if (err) return next(err);
      req.session.user = publicUser(u);
      const token = issue(req);
      res.json({ user: req.session.user, csrfToken: token });
    });
  } catch (e) { next(e); }
});

router.post('/logout', function (req, res, next) {
  req.session.destroy(function (err) {
    if (err) return next(err);
    res.clearCookie('mc.sid');
    res.json({ ok: true });
  });
});

router.get('/me', function (req, res) { res.json({ user: req.session.user || null }); });

module.exports = router;
