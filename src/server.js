// A small local web server. It listens on 127.0.0.1 only, so nothing else on your network can reach it.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AI_MODES, aiClassifier } from './ai.js';
import { canEncrypt, loginStore, protect } from './credentials.js';
import { applicationsFromCsv } from './csv.js';
import { openDatabase } from './db.js';
import { demoMailbox, seedDemo } from './demo.js';
import { fetchCandidates, openMailbox } from './mailbox.js';
import { checkEmail } from './sync.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const WEB = path.join(ROOT, 'web');
const STATIC = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/favicon.svg': ['favicon.svg', 'image/svg+xml'] };
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const PROVIDERS = { 'gmail.com': 'imap.gmail.com', 'googlemail.com': 'imap.gmail.com', 'outlook.com': 'outlook.office365.com', 'hotmail.com': 'outlook.office365.com', 'live.com': 'outlook.office365.com', 'yahoo.com': 'imap.mail.yahoo.com', 'icloud.com': 'imap.mail.me.com', 'fastmail.com': 'imap.fastmail.com' };

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function readSettings(file) {
  try {
    return { aiMode: 'off', ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    return { aiMode: 'off' };
  }
}

const readWebFile = (file) => fs.readFileSync(path.join(WEB, file));

/**
 * Builds the server. Demo mode keeps everything in memory and reads a made-up mailbox.
 * readStatic(file) returns a page file's contents; the .exe build reads them from inside itself.
 */
export function createApp({ demo = false, dataDir = path.join(ROOT, 'data'), readStatic = readWebFile } = {}) {
  if (!demo) fs.mkdirSync(dataDir, { recursive: true });
  const db = openDatabase(demo ? ':memory:' : path.join(dataDir, 'jobstatus.db'));
  if (demo) seedDemo(db);
  const logins = demo ? null : loginStore(dataDir);
  const settingsFile = path.join(dataDir, 'settings.json');
  let settings = demo ? { aiMode: 'off' } : readSettings(settingsFile);
  let demoState = { lastSync: '', lastError: '' };
  let checking = false;

  const mailboxState = () => {
    if (demo) return { connected: true, email: 'alex@demo.example', host: 'demo mailbox', ...demoState, checking };
    const login = logins.read();
    return { connected: Boolean(login), email: login?.email || '', host: login?.host || '', lastSync: login?.lastSync || '', lastError: login?.lastError || '', checking };
  };

  async function runCheck() {
    if (checking) throw new HttpError(409, 'Already checking your email.');
    checking = true;
    try {
      const ai = aiClassifier(settings.aiMode);
      let fetchMessages;
      if (demo) fetchMessages = async () => demoMailbox;
      else {
        const login = logins.read();
        if (!login) throw new HttpError(400, 'Connect your mailbox first.');
        const password = await logins.password();
        fetchMessages = (applications) => fetchCandidates(login, password, applications);
      }
      const result = await checkEmail({ db, fetchMessages, ai });
      const done = { lastSync: new Date().toISOString(), lastError: '' };
      if (demo) demoState = done;
      else logins.update(done);
      return result;
    } catch (error) {
      if (demo) demoState.lastError = error.message;
      else logins.update({ lastError: error.message });
      throw error;
    } finally {
      checking = false;
    }
  }

  const routes = {
    'GET /api/state': () => ({
      demo,
      mailbox: mailboxState(),
      settings,
      aiModes: AI_MODES,
      apiKeySet: Boolean(process.env.ANTHROPIC_API_KEY),
      canSavePassword: canEncrypt,
      applications: db.listApplications(),
    }),
    'POST /api/applications': (body) => ({ id: db.addApplication(body) }),
    'PATCH /api/applications/:id': (body, id) => { db.updateApplication(id, body); return { ok: true }; },
    'DELETE /api/applications/:id': (body, id) => { db.deleteApplication(id); return { ok: true }; },
    'POST /api/import': (body) => {
      const { applications, skipped } = applicationsFromCsv(body.csv);
      for (const application of applications) db.addApplication(application);
      return { imported: applications.length, skipped };
    },
    'POST /api/check': () => runCheck(),
    'POST /api/settings': (body) => {
      if (!AI_MODES.includes(body.aiMode)) throw new HttpError(400, 'Unknown AI mode.');
      if (body.aiMode === 'anthropic-api' && !process.env.ANTHROPIC_API_KEY) throw new HttpError(400, 'Set ANTHROPIC_API_KEY before starting the app to use the API.');
      settings = { ...settings, aiMode: body.aiMode };
      if (!demo) fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 1));
      return { settings };
    },
    'POST /api/mailbox/connect': async (body) => {
      if (demo) throw new HttpError(400, 'Demo mode uses a made-up mailbox. Run npm start to connect a real one.');
      const email = String(body.email || '').trim();
      const password = String(body.password || '').replace(/\s+/g, '');
      const host = String(body.host || '').trim() || PROVIDERS[email.split('@')[1]?.toLowerCase()] || '';
      const port = Number(body.port) || 993;
      if (!email || !password) throw new HttpError(400, 'Enter your email address and app password.');
      if (!host) throw new HttpError(400, 'Enter your provider\'s IMAP server.');
      // Log in once to prove it works before anything is saved.
      const client = await openMailbox({ host, port, email, password });
      await client.logout().catch(() => {});
      logins.write({ email, host, port, secret: await protect(password) });
      return { ok: true };
    },
    'POST /api/mailbox/disconnect': () => {
      if (!demo) logins.remove();
      return { ok: true };
    },
  };

  function route(method, url) {
    for (const [key, handler] of Object.entries(routes)) {
      const [verb, pattern] = key.split(' ');
      if (verb !== method) continue;
      const match = url.match(new RegExp(`^${pattern.replace(':id', '(\\d+)')}$`));
      if (match) return (body) => handler(body, match[1] ? Number(match[1]) : undefined);
    }
    return null;
  }

  async function readJson(req) {
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) throw new HttpError(413, 'That request is too large.');
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new HttpError(400, 'The request was not valid JSON.');
    }
  }

  const server = http.createServer(async (req, res) => {
    const send = (status, body, type = 'application/json') => {
      res.writeHead(status, {
        'content-type': `${type}; charset=utf-8`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'content-security-policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
      });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    try {
      // Only answer to localhost names. This blocks DNS rebinding, where a web page points its own domain at 127.0.0.1.
      const host = String(req.headers.host || '').replace(/:\d+$/, '');
      if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw new HttpError(403, 'This app only answers on localhost.');
      const url = new URL(req.url, 'http://localhost').pathname;

      if (req.method === 'GET' && STATIC[url]) {
        const [file, type] = STATIC[url];
        return send(200, readStatic(file), type);
      }
      const handler = route(req.method, url);
      if (!handler) throw new HttpError(404, 'Not found.');
      if (req.method !== 'GET') {
        // Other websites can't send JSON here without a CORS preflight, which this server never approves.
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'Send JSON.');
        const origin = req.headers.origin;
        if (origin && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)) throw new HttpError(403, 'Cross-site requests are not allowed.');
      }
      const body = req.method === 'GET' ? {} : await readJson(req);
      return send(200, await handler(body));
    } catch (error) {
      return send(error.status || 400, { error: error.message });
    }
  });

  return { server, db, runCheck };
}

/** Reads --demo and --port=N, starts the server, and resolves with its address once it is listening. */
export async function start({ argv = process.argv, dataDir, readStatic } = {}) {
  const demo = argv.includes('--demo');
  const portArg = argv.find((arg) => arg.startsWith('--port='));
  const port = Number(portArg?.split('=')[1] || process.env.PORT || (demo ? 4871 : 4870));
  const { server, runCheck } = createApp({ demo, dataDir: dataDir || process.env.JOBSTATUS_DATA || undefined, readStatic });
  if (demo) await runCheck();
  await new Promise((resolve, reject) => {
    server.once('error', (error) => reject(error.code === 'EADDRINUSE' ? new Error(`Port ${port} is already in use. Is JobStatus already running?`) : error));
    server.listen(port, '127.0.0.1', resolve);
  });
  const url = `http://localhost:${port}`;
  console.log(`JobStatus${demo ? ' demo' : ''} is running at ${url}`);
  return { server, url };
}
