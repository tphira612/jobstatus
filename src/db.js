// Local SQLite storage, using the database built into Node. Nothing here leaves your computer.
import { DatabaseSync } from 'node:sqlite';
import { STATUSES, applicationStatus, pendingAction } from './status.js';

const EDITABLE = ['company', 'title', 'applied_at', 'url', 'notes', 'status_override'];

export function openDatabase(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company TEXT NOT NULL,
      title TEXT NOT NULL,
      applied_at TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status_override TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS emails (
      id TEXT PRIMARY KEY,
      application_id INTEGER REFERENCES applications(id) ON DELETE CASCADE,
      subject TEXT NOT NULL DEFAULT '',
      sender TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      action TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      classified_by TEXT NOT NULL DEFAULT 'rules'
    );
    CREATE INDEX IF NOT EXISTS idx_emails_application ON emails(application_id);
  `);

  const clean = (fields) => {
    const out = {};
    for (const key of EDITABLE) {
      if (!(key in fields)) continue;
      const value = fields[key] == null ? null : String(fields[key]).trim();
      if (key === 'status_override') out[key] = STATUSES.includes(value) ? value : null;
      else out[key] = value ?? '';
    }
    return out;
  };

  function addApplication(fields) {
    const values = clean(fields);
    if (!values.company || !values.title) throw new Error('Company and role are both needed.');
    const applied = values.applied_at || new Date().toISOString().slice(0, 10);
    const { lastInsertRowid } = db.prepare('INSERT INTO applications (company, title, applied_at, url, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(values.company, values.title, applied, values.url || '', values.notes || '', new Date().toISOString());
    return Number(lastInsertRowid);
  }

  function updateApplication(id, fields) {
    const values = clean(fields);
    if ('company' in values && !values.company) throw new Error('Company can\'t be empty.');
    if ('title' in values && !values.title) throw new Error('Role can\'t be empty.');
    const keys = Object.keys(values);
    if (!keys.length) return;
    db.prepare(`UPDATE applications SET ${keys.map((key) => `${key} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((key) => values[key]), id);
  }

  const deleteApplication = (id) => db.prepare('DELETE FROM applications WHERE id = ?').run(id);

  const rawApplications = () => db.prepare('SELECT * FROM applications ORDER BY applied_at DESC, id DESC').all().map((row) => ({ ...row }));

  /** Every application with its emails, newest first, and the status they add up to. */
  function listApplications() {
    const emails = db.prepare('SELECT * FROM emails WHERE application_id IS NOT NULL ORDER BY date DESC').all();
    return rawApplications().map((application) => {
      const own = emails.filter((email) => email.application_id === application.id).map((email) => ({ ...email }));
      const status = applicationStatus(own, application.status_override);
      return { ...application, emails: own, status, action: pendingAction(own, status)?.action || '' };
    });
  }

  const hasEmail = (id) => Boolean(db.prepare('SELECT 1 FROM emails WHERE id = ?').get(id));

  function addEmail(email) {
    db.prepare(`INSERT OR REPLACE INTO emails (id, application_id, subject, sender, date, status, summary, action, link, classified_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(email.id, email.application_id ?? null, email.subject || '', email.sender || '', email.date || '', email.status, email.summary || '', email.action || '', email.link || '', email.classified_by || 'rules');
  }

  return { addApplication, updateApplication, deleteApplication, listApplications, rawApplications, hasEmail, addEmail, close: () => db.close() };
}
