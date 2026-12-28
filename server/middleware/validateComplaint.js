// Server-side checks for a new complaint. These repeat the rules on the Report a Concern form
// because the browser can never be trusted. Field messages are shown next to the matching form field.
const STATIONS = require('../config/stations');
const CONCERNS = require('../config/concerns');

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function clean(v) { return typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : ''; }

function validateComplaint(req, res, next) {
  const b = req.body || {};
  const data = { concern: clean(b.type), description: clean(b.description), station: clean(b.station), landmark: clean(b.landmark) };
  const fields = {};
  if (CONCERNS.indexOf(data.concern) === -1) fields.type = 'Choose the type of concern.';
  if (data.description.length < 20 || data.description.length > 600) fields.description = 'Write between 20 and 600 characters so the team understands the problem.';
  else if (CONTROL.test(data.description)) fields.description = 'The description contains characters that are not allowed.';
  if (STATIONS.indexOf(data.station) === -1) fields.station = 'Choose the nearest station.';
  if (data.landmark.length < 3 || data.landmark.length > 120) fields.landmark = 'Add a road or landmark (3 to 120 characters).';
  else if (CONTROL.test(data.landmark)) fields.landmark = 'The road or landmark contains characters that are not allowed.';

  if (Object.keys(fields).length) {
    if (req.file) require('fs').unlink(req.file.path, function () {});
    return res.status(400).json({ error: 'validation', message: 'Please fix the highlighted fields.', fields: fields });
  }
  req.complaintData = data;
  next();
}

module.exports = validateComplaint;
