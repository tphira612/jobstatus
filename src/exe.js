// Entry point for the Windows .exe. The page files are packed inside the program, your data is kept in
// %LOCALAPPDATA%\JobStatus, and the dashboard opens in your default browser.
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { getAsset } from 'node:sea';
import { start } from './server.js';

const dataDir = process.env.JOBSTATUS_DATA || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'JobStatus');

start({ dataDir, readStatic: (file) => Buffer.from(getAsset(file)) }).then(({ url }) => {
  if (!process.argv.includes('--demo')) console.log(`Your data is saved in ${dataDir}`);
  console.log('Keep this window open while you use JobStatus. Close it to stop.');
  if (!process.argv.includes('--no-browser')) execFile('cmd', ['/c', 'start', '', url], { windowsHide: true });
}, (error) => {
  // Keep the window open so the message can be read.
  console.error(error.message);
  console.error('Press Ctrl+C to close this window.');
  setInterval(() => {}, 1 << 30);
});
