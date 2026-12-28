// SQLite connection and schema. Only models/ talk to this file.
// To move to PostgreSQL or MySQL, change this file and models/complaintModel.js. Controllers and routes stay the same.
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const file = process.env.DATABASE_FILE || path.join(__dirname, 'data', 'mutiara.db');
if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });

const db = new Database(file);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','authority','admin')),
  authority TEXT CHECK (authority IN ('contractor','police','government')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS complaints (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  concern TEXT NOT NULL,
  description TEXT NOT NULL,
  station TEXT NOT NULL,
  landmark TEXT NOT NULL,
  photo_file TEXT,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received','forwarded','action','resolved')),
  forwarded_to TEXT CHECK (forwarded_to IN ('contractor','police','government')),
  response TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_complaints_user ON complaints(user_id);
CREATE TABLE IF NOT EXISTS complaint_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  changed_by INTEGER REFERENCES users(id),
  changed_at TEXT NOT NULL
);
`);

module.exports = db;
