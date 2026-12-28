// Demo data for local testing and the live demo. Run once:  npm run seed
// Creates one demo citizen with three reports at different stages. Change the password before any real use.
const bcrypt = require('bcryptjs');
const db = require('./db');
const model = require('./models/complaintModel');

(async function () {
  const email = 'aisyah@email.com';
  let u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!u) {
    db.prepare('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)')
      .run('Nur Aisyah', email, bcrypt.hashSync(process.env.DEMO_PASSWORD || 'Aisyah#2026', 10), 'user', new Date().toISOString());
    u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  }
  if (db.prepare('SELECT COUNT(*) AS n FROM complaints WHERE user_id = ?').get(u.id).n === 0) {
    const a = await model.create(u.id, { concern: 'Noise and dust', description: 'Night-time noise from utility works near the Snake Temple', station: 'S14', landmark: 'Jalan Sultan Azlan Shah', at: '2026-11-08T15:40:00Z' });
    await model.changeStatus(a.ticket, 'forwarded', { forwardedTo: 'contractor', at: '2026-11-09T01:05:00Z' });
    await model.changeStatus(a.ticket, 'action', { at: '2026-11-12T02:15:00Z', response: 'Thank you for your report. Noisy cutting will stop by 11.00 pm from 13 Nov, and quieter equipment is being used after that. Contractor site team, FIZ North.' });
    const b = await model.create(u.id, { concern: 'Blocked access', description: 'Temporary footpath near Bukit Jambul has no ramp for wheelchairs', station: 'S09', landmark: 'Jalan Tun Dr Awang', at: '2026-11-02T10:10:00Z' });
    await model.changeStatus(b.ticket, 'forwarded', { forwardedTo: 'government', at: '2026-11-03T00:50:00Z' });
    await model.changeStatus(b.ticket, 'action', { at: '2026-11-05T06:00:00Z' });
    await model.changeStatus(b.ticket, 'resolved', { at: '2026-11-09T08:30:00Z', response: 'A ramp and handrail were added at both ends of the temporary footpath. Please report again if anything is still hard to use. Penang State Government.' });
    const c = await model.create(u.id, { concern: 'Road closure', description: 'No advance warning sign before the lane closure on Lim Chong Eu Expressway', station: 'S15', landmark: 'Lim Chong Eu Expressway', at: '2026-11-11T14:20:00Z' });
    await model.changeStatus(c.ticket, 'forwarded', { forwardedTo: 'police', at: '2026-11-12T01:30:00Z' });
  }
  console.log('Seed done. Demo login: ' + email);
})();
