// Complaint data access. Every function is async and uses parameterised queries only,
// so a later move to PostgreSQL or MySQL changes this file and nothing else.
const db = require('../db');

const STATUSES = ['received', 'forwarded', 'action', 'resolved'];
const AUTHORITIES = ['contractor', 'police', 'government'];

function now() { return new Date().toISOString(); }

function nextTicket(year) {
  const row = db.prepare("SELECT MAX(CAST(SUBSTR(ticket, 9) AS INTEGER)) AS m FROM complaints WHERE ticket LIKE ?").get('MC-' + year + '-%');
  // Numbers start at 04850 so they match the ticket IDs shown in the design (e.g. MC-2026-04817).
  return 'MC-' + year + '-' + String(Math.max(row.m || 0, 4849) + 1).padStart(5, '0');
}

function historyOf(id) {
  return db.prepare('SELECT status, changed_at AS at FROM complaint_history WHERE complaint_id = ? ORDER BY id').all(id);
}

function toApi(row) {
  return {
    ticket: row.ticket,
    concern: row.concern,
    description: row.description,
    station: row.station,
    landmark: row.landmark,
    status: row.status,
    forwardedTo: row.forwarded_to,
    response: row.response,
    hasPhoto: !!row.photo_file,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    history: historyOf(row.id)
  };
}

// Save a new complaint with status "received" and its first history entry. Returns the API shape.
async function create(userId, data) {
  const run = db.transaction(function () {
    const ts = data.at || now();     // data.at is only for seeding demo data
    const ticket = nextTicket(new Date(ts).getUTCFullYear());
    const info = db.prepare(
      'INSERT INTO complaints (ticket, user_id, concern, description, station, landmark, photo_file, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(ticket, userId, data.concern, data.description, data.station, data.landmark, data.photoFile || null, 'received', ts, ts);
    db.prepare('INSERT INTO complaint_history (complaint_id, status, changed_by, changed_at) VALUES (?, ?, ?, ?)').run(info.lastInsertRowid, 'received', userId, ts);
    return ticket;
  });
  return getByTicket(run());
}

async function getByTicket(ticket) {
  const row = db.prepare('SELECT * FROM complaints WHERE ticket = ?').get(ticket);
  return row ? toApi(row) : null;
}

// Owner-only lookups: a ticket that belongs to someone else behaves exactly like a ticket that does not exist.
async function getForOwner(ticket, userId) {
  const row = db.prepare('SELECT * FROM complaints WHERE ticket = ? AND user_id = ?').get(ticket, userId);
  return row ? toApi(row) : null;
}

async function listForOwner(userId) {
  return db.prepare('SELECT * FROM complaints WHERE user_id = ? ORDER BY id DESC').all(userId).map(toApi);
}

async function photoFileFor(ticket, userId) {
  const row = db.prepare('SELECT photo_file FROM complaints WHERE ticket = ? AND (user_id = ? OR ? IS NULL)').get(ticket, userId, userId);
  return row && row.photo_file ? row.photo_file : null;
}

// Move a complaint one step forward (received > forwarded > action > resolved).
// Used by the Authority Portal and Admin Dashboard (Adam). opts: { by, forwardedTo, response }
async function changeStatus(ticket, newStatus, opts) {
  opts = opts || {};
  const run = db.transaction(function () {
    const row = db.prepare('SELECT * FROM complaints WHERE ticket = ?').get(ticket);
    if (!row) { const e = new Error('Complaint not found'); e.code = 'NOT_FOUND'; throw e; }
    if (STATUSES.indexOf(newStatus) !== STATUSES.indexOf(row.status) + 1) {
      const e = new Error('Cannot move from ' + row.status + ' to ' + newStatus); e.code = 'BAD_TRANSITION'; throw e;
    }
    let forwardedTo = row.forwarded_to;
    if (newStatus === 'forwarded') {
      if (AUTHORITIES.indexOf(opts.forwardedTo) === -1) { const e = new Error('forwardedTo must be contractor, police or government'); e.code = 'BAD_AUTHORITY'; throw e; }
      forwardedTo = opts.forwardedTo;
    }
    const ts = opts.at || now();
    db.prepare('UPDATE complaints SET status = ?, forwarded_to = ?, response = ?, updated_at = ? WHERE id = ?')
      .run(newStatus, forwardedTo, typeof opts.response === 'string' ? opts.response : row.response, ts, row.id);
    db.prepare('INSERT INTO complaint_history (complaint_id, status, changed_by, changed_at) VALUES (?, ?, ?, ?)').run(row.id, newStatus, opts.by || null, ts);
  });
  run();
  return getByTicket(ticket);
}

module.exports = { STATUSES, create, getByTicket, getForOwner, listForOwner, photoFileFor, changeStatus };
