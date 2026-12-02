// Reads your mailbox over IMAP. It opens folders read-only (IMAP EXAMINE), so it can't move, delete,
// or mark anything, and emails you haven't opened stay unread.
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { searchTerm } from './match.js';

const MESSAGES_PER_APPLICATION = 25;
const MAX_MESSAGE_BYTES = 60000;
const TEXT_CHARS = 4000;
const DAY_MS = 24 * 60 * 60 * 1000;

export async function openMailbox({ host, port, email, password }) {
  const client = new ImapFlow({ host, port: Number(port) || 993, secure: true, auth: { user: email, pass: password }, logger: false });
  client.on('error', () => {}); // A dropped connection is reported by the call in progress.
  try {
    await client.connect();
  } catch (error) {
    throw new Error(error.authenticationFailed
      ? 'The mail server refused that login. Check the address and app password.'
      : `Could not reach ${host}: ${error.message}`);
  }
  return client;
}

/** Gmail keeps every email in All Mail, including archived ones. Other providers use the inbox. */
async function folderToRead(client) {
  const boxes = await client.list();
  return boxes.find((box) => box.specialUse === '\\All')?.path || 'INBOX';
}

// Gmail can link straight to a conversation. Other providers have no standard web link.
const gmailLink = (host, email, threadId) => (/gmail\.com$/i.test(host) && threadId
  ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(email)}#all/${BigInt(threadId).toString(16)}`
  : '');

/** Finds emails that mention each application's company, sent since you applied. */
export async function fetchCandidates(login, password, applications) {
  const client = await openMailbox({ ...login, password });
  const found = new Map();
  try {
    const lock = await client.getMailboxLock(await folderToRead(client), { readOnly: true });
    try {
      for (const application of applications) {
        const term = searchTerm(application.company);
        if (!term) continue;
        const since = new Date(new Date(application.applied_at).getTime() - DAY_MS);
        const uids = (await client.search({ since: Number.isNaN(since.getTime()) ? new Date(0) : since, text: term }, { uid: true })) || [];
        for (const uid of uids.slice(-MESSAGES_PER_APPLICATION)) {
          // `source` is fetched with BODY.PEEK, which reads without setting the Seen flag.
          const message = await client.fetchOne(uid, { envelope: true, emailId: true, threadId: true, source: { maxLength: MAX_MESSAGE_BYTES } }, { uid: true });
          if (!message) continue;
          const id = String(message.emailId || message.envelope?.messageId || uid);
          if (found.has(id)) continue;
          const from = message.envelope?.from?.[0] || {};
          if (String(from.address).toLowerCase() === String(login.email).toLowerCase()) continue;
          const parsed = await simpleParser(message.source).catch(() => null);
          found.set(id, {
            id,
            subject: message.envelope?.subject || '',
            from: from.address || '',
            fromName: from.name || '',
            date: message.envelope?.date ? new Date(message.envelope.date).toISOString() : '',
            text: String(parsed?.text || '').replace(/\s+/g, ' ').trim().slice(0, TEXT_CHARS),
            link: gmailLink(login.host, login.email, message.threadId),
          });
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
  return [...found.values()];
}
