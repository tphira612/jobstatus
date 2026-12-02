// Keeps the mailbox app password encrypted at rest.
// On Windows it uses DPAPI through PowerShell, which ties the encryption to your Windows user account:
// the saved file is useless to anyone who copies it to another account or computer.
// Elsewhere nothing is saved, and the password comes from the JOBSTATUS_IMAP_PASSWORD environment variable.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

const powershell = async (script, env) => (await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
  windowsHide: true,
  // The secret travels in an environment variable, never on the command line where other programs could see it.
  env: { ...process.env, ...env },
})).stdout.trim();

export const canEncrypt = process.platform === 'win32';

export async function protect(secret) {
  if (!canEncrypt) throw new Error('Saving passwords is only supported on Windows. Set JOBSTATUS_IMAP_PASSWORD instead.');
  return powershell('ConvertTo-SecureString $env:JOBSTATUS_SECRET -AsPlainText -Force | ConvertFrom-SecureString', { JOBSTATUS_SECRET: secret });
}

export async function unprotect(blob) {
  return powershell('$s = ConvertTo-SecureString $env:JOBSTATUS_BLOB; [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))', { JOBSTATUS_BLOB: blob });
}

/** The saved mailbox login. The password is only ever stored encrypted, and never sent to the page. */
export function loginStore(dataDir) {
  const file = path.join(dataDir, 'mailbox.json');
  const read = () => {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return null;
    }
  };
  const write = (login) => fs.writeFileSync(file, JSON.stringify(login, null, 1), { mode: 0o600 });
  return {
    read,
    write,
    update: (fields) => { const login = read(); if (login) write({ ...login, ...fields }); },
    remove: () => fs.rmSync(file, { force: true }),
    async password() {
      const login = read();
      if (login?.secret) return unprotect(login.secret);
      if (process.env.JOBSTATUS_IMAP_PASSWORD) return process.env.JOBSTATUS_IMAP_PASSWORD;
      throw new Error('No saved password. Connect your mailbox first.');
    },
  };
}
