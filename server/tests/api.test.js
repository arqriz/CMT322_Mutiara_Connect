// Run with:  npm test
process.env.DATABASE_FILE = ':memory:';
process.env.UPLOAD_DIR = require('path').join(require('os').tmpdir(), 'mc-test-uploads-' + process.pid);
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const app = require('../app');
const model = require('../models/complaintModel');

let server, base;
before(function () { return new Promise(function (r) { server = http.createServer(app).listen(0, function () { base = 'http://127.0.0.1:' + server.address().port; r(); }); }); });
after(function () { server.close(); });

// Tiny browser: keeps the session cookie and the CSRF token like the real pages do.
function browser() {
  let cookie = '', csrf = null;
  const b = {
    async call(method, url, body) {
      const headers = {};
      if (cookie) headers.cookie = cookie;
      if (method !== 'GET' && csrf) headers['x-csrf-token'] = csrf;
      let payload;
      if (body instanceof FormData) payload = body;
      else if (body) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
      const res = await fetch(base + url, { method, headers, body: payload, redirect: 'manual' });
      const sc = res.headers.getSetCookie();
      if (sc.length) cookie = sc.map(function (c) { return c.split(';')[0]; }).join('; ');
      const type = res.headers.get('content-type') || '';
      const data = type.includes('json') ? await res.json() : await res.arrayBuffer();
      return { status: res.status, data: data, headers: res.headers, setCookie: sc };
    },
    async token() { const r = await b.call('GET', '/api/csrf-token'); csrf = r.data.token; return csrf; },
    async login(email, password) { await b.token(); const r = await b.call('POST', '/api/auth/login', { email: email, password: password }); if (r.status === 200) csrf = r.data.csrfToken; return r; }
  };
  return b;
}

const good = { type: 'Noise and dust', description: 'Piling noise continues after midnight near the apartments.', station: 'S07', landmark: 'Jalan Tengah, Bayan Baru' };
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da6360000002000001e221bc330000000049454e44ae426082', 'hex');

async function newUser(email) {
  const b = browser(); await b.token();
  const r = await b.call('POST', '/api/auth/register', { name: 'Test User', email: email, password: 'Password#123' });
  assert.equal(r.status, 201);
  const l = await b.login(email, 'Password#123'); assert.equal(l.status, 200);
  return b;
}

test('CSRF: a POST without the token is rejected', async function () {
  const b = browser();
  const r = await b.call('POST', '/api/auth/login', { email: 'a@b.com', password: 'x' });
  assert.equal(r.status, 403); assert.equal(r.data.error, 'csrf');
});

test('register: validation, success and duplicate email', async function () {
  const b = browser(); await b.token();
  const bad = await b.call('POST', '/api/auth/register', { name: 'Al', email: 'nope', password: 'short' });
  assert.equal(bad.status, 400); assert.ok(bad.data.fields.name && bad.data.fields.email && bad.data.fields.password);
  const ok = await b.call('POST', '/api/auth/register', { name: 'Nur Aisyah', email: 'reg@email.com', password: 'Password#123' });
  assert.equal(ok.status, 201); assert.equal(ok.data.user.role, 'user'); assert.equal(ok.data.user.password_hash, undefined);
  const dup = await b.call('POST', '/api/auth/register', { name: 'Nur Aisyah', email: 'REG@email.com', password: 'Password#123' });
  assert.equal(dup.status, 409);
});

test('login: wrong password fails, right one sets an HttpOnly SameSite cookie', async function () {
  const b = browser(); await b.token();
  await b.call('POST', '/api/auth/register', { name: 'Login Test', email: 'login@email.com', password: 'Password#123' });
  const bad = await b.call('POST', '/api/auth/login', { email: 'login@email.com', password: 'wrongpassword' });
  assert.equal(bad.status, 401);
  const good = await b.call('POST', '/api/auth/login', { email: 'login@email.com', password: 'Password#123' });
  assert.equal(good.status, 200);
  const cookie = good.setCookie.join(';');
  assert.match(cookie, /HttpOnly/i); assert.match(cookie, /SameSite=Lax/i);
  const me = await b.call('GET', '/api/auth/me'); assert.equal(me.data.user.email, 'login@email.com');
});

test('complaints need a login', async function () {
  const b = browser(); await b.token();
  assert.equal((await b.call('GET', '/api/complaints/mine')).status, 401);
  assert.equal((await b.call('POST', '/api/complaints', good)).status, 401);
});

test('submit: returns a ticket ID in MC-YYYY-NNNNN form, status received, and IDs count up', async function () {
  const b = await newUser('submit@email.com');
  const r1 = await b.call('POST', '/api/complaints', good);
  assert.equal(r1.status, 201);
  const c = r1.data.complaint;
  assert.match(c.ticket, /^MC-\d{4}-\d{5}$/);
  assert.equal(c.status, 'received'); assert.equal(c.history.length, 1); assert.equal(c.history[0].status, 'received');
  const r2 = await b.call('POST', '/api/complaints', good);
  assert.equal(Number(r2.data.complaint.ticket.slice(8)), Number(c.ticket.slice(8)) + 1);
});

test('submit: server rejects bad input even if the form checks were skipped', async function () {
  const b = await newUser('bad@email.com');
  const r = await b.call('POST', '/api/complaints', { type: 'Hacking', description: 'short', station: 'ZZZ', landmark: 'x' });
  assert.equal(r.status, 400);
  assert.deepEqual(Object.keys(r.data.fields).sort(), ['description', 'landmark', 'station', 'type']);
  const long = await b.call('POST', '/api/complaints', Object.assign({}, good, { description: 'x'.repeat(601) }));
  assert.equal(long.status, 400);
});

test('My Reports and detail: users see only their own tickets', async function () {
  const a = await newUser('owner@email.com'), o = await newUser('other@email.com');
  const t = (await a.call('POST', '/api/complaints', good)).data.complaint.ticket;
  assert.equal((await a.call('GET', '/api/complaints/' + t)).status, 200);
  assert.equal((await a.call('GET', '/api/complaints/mine')).data.complaints.some(function (c) { return c.ticket === t; }), true);
  assert.equal((await o.call('GET', '/api/complaints/' + t)).status, 404);
  assert.equal((await o.call('GET', '/api/complaints/mine')).data.complaints.some(function (c) { return c.ticket === t; }), false);
});

test('ticket path: wrong format and SQL injection are refused', async function () {
  const b = await newUser('inj@email.com');
  assert.equal((await b.call('GET', '/api/complaints/abc')).status, 400);
  assert.equal((await b.call('GET', "/api/complaints/" + encodeURIComponent("MC-2026-00001' OR '1'='1"))).status, 400);
});

test('status tracking: only one step forward, history grows, response shows on the report', async function () {
  const b = await newUser('track@email.com');
  const t = (await b.call('POST', '/api/complaints', good)).data.complaint.ticket;
  await assert.rejects(model.changeStatus(t, 'resolved'), { code: 'BAD_TRANSITION' });
  await assert.rejects(model.changeStatus(t, 'forwarded', { forwardedTo: 'nobody' }), { code: 'BAD_AUTHORITY' });
  await model.changeStatus(t, 'forwarded', { forwardedTo: 'contractor' });
  await model.changeStatus(t, 'action', { response: 'Quieter equipment from tonight.' });
  const c = (await b.call('GET', '/api/complaints/' + t)).data.complaint;
  assert.equal(c.status, 'action'); assert.equal(c.forwardedTo, 'contractor');
  assert.deepEqual(c.history.map(function (h) { return h.status; }), ['received', 'forwarded', 'action']);
  assert.equal(c.response, 'Quieter equipment from tonight.');
  await assert.rejects(model.changeStatus('MC-2026-99999', 'forwarded', { forwardedTo: 'police' }), { code: 'NOT_FOUND' });
});

test('script tags are stored as plain text and returned unchanged (the page escapes them when drawing)', async function () {
  const b = await newUser('xss@email.com');
  const d = 'Test <script>alert(1)</script> noise at night near site';
  const c = (await b.call('POST', '/api/complaints', Object.assign({}, good, { description: d }))).data.complaint;
  assert.equal(c.description, d);
});

test('photo: valid PNG accepted and owner-only; fake image and wrong type refused', async function () {
  const a = await newUser('photo@email.com'), o = await newUser('photo2@email.com');
  function form(buf, name, type) { const f = new FormData(); Object.keys(good).forEach(function (k) { f.append(k, good[k]); }); if (buf) f.append('photo', new Blob([buf], { type: type }), name); return f; }
  const ok = await a.call('POST', '/api/complaints', form(PNG, 'site.png', 'image/png'));
  assert.equal(ok.status, 201); assert.equal(ok.data.complaint.hasPhoto, true);
  const t = ok.data.complaint.ticket;
  const img = await a.call('GET', '/api/complaints/' + t + '/photo');
  assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png'); assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await o.call('GET', '/api/complaints/' + t + '/photo')).status, 404);
  const fake = await a.call('POST', '/api/complaints', form(Buffer.from('<?php echo 1; ?>'), 'evil.png', 'image/png'));
  assert.equal(fake.status, 400); assert.ok(fake.data.fields.photo);
  const wrong = await a.call('POST', '/api/complaints', form(Buffer.from('hello'), 'notes.txt', 'text/plain'));
  assert.equal(wrong.status, 400);
  const big = await a.call('POST', '/api/complaints', form(Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), 'big.png', 'image/png'));
  assert.equal(big.status, 400);
});

test('logout ends the session', async function () {
  const b = await newUser('out@email.com');
  assert.equal((await b.call('POST', '/api/auth/logout')).status, 200);
  assert.equal((await b.call('GET', '/api/auth/me')).data.user, null);
  assert.equal((await b.call('GET', '/api/complaints/mine')).status, 401);
});

test('static site: pages load but server source and data stay private', async function () {
  const b = browser();
  assert.equal((await b.call('GET', '/')).status, 200);
  assert.equal((await b.call('GET', '/login.html')).status, 200);
  for (const p of ['/server/app.js', '/server/data/mutiara.db', '/.git/config', '/package.json', '/..%2fserver%2fapp.js']) {
    const r = await b.call('GET', p); assert.ok(r.status === 404 || r.status === 400, p + ' returned ' + r.status);
  }
});
