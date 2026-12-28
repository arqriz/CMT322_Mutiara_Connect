// Complaint controller: reads the request, calls the model, sends the JSON reply.
const path = require('path');
const model = require('../models/complaintModel');
const { UPLOAD_DIR } = require('../middleware/upload');
const { getUser } = require('../middleware/requireRole');

const TICKET = /^MC-\d{4}-\d{5}$/;

// POST /api/complaints
async function create(req, res) {
  const user = getUser(req);
  const complaint = await model.create(user.id, Object.assign({}, req.complaintData, { photoFile: req.file ? req.file.filename : null }));
  res.status(201).json({ complaint: complaint });
}

// GET /api/complaints/mine
async function mine(req, res) {
  res.json({ complaints: await model.listForOwner(getUser(req).id) });
}

// GET /api/complaints/:ticket  (own tickets only)
async function detail(req, res) {
  const ticket = String(req.params.ticket).toUpperCase();
  if (!TICKET.test(ticket)) return res.status(400).json({ error: 'bad_ticket', message: 'Ticket IDs look like MC-2026-04817.' });
  const c = await model.getForOwner(ticket, getUser(req).id);
  if (!c) return res.status(404).json({ error: 'not_found', message: 'No report found with ticket ID ' + ticket + ' in your account.' });
  res.json({ complaint: c });
}

// GET /api/complaints/:ticket/photo  (own tickets only)
async function photo(req, res) {
  const ticket = String(req.params.ticket).toUpperCase();
  if (!TICKET.test(ticket)) return res.status(404).end();
  const file = await model.photoFileFor(ticket, getUser(req).id);
  if (!file) return res.status(404).end();
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', 'private, max-age=3600');
  res.sendFile(path.join(UPLOAD_DIR, path.basename(file)));
}

module.exports = { create, mine, detail, photo };
