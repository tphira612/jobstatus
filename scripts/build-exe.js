// Builds dist/JobStatus.exe, a single Windows program with Node.js, the app and its page inside.
// 1. esbuild bundles the code and its dependencies into one CommonJS file.
// 2. Node's single executable application support (node --build-sea) copies the node binary and injects
//    that file plus the web assets into it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const BUNDLE = path.join(DIST, 'jobstatus.cjs');
const EXE = path.join(DIST, 'JobStatus.exe');
const WEB_FILES = ['index.html', 'app.js', 'style.css', 'favicon.svg'];

if (process.platform !== 'win32') throw new Error('Build the .exe on Windows.');
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);

await build({
  entryPoints: [path.join(ROOT, 'src', 'exe.js')],
  outfile: BUNDLE,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  // ES modules know their own location through import.meta.url, which CommonJS lacks.
  define: { 'import.meta.url': '__jobstatusUrl' },
  banner: { js: 'const __jobstatusUrl = require("node:url").pathToFileURL(__filename).href;' },
  logLevel: 'warning',
});

const config = path.join(DIST, 'sea-config.json');
fs.writeFileSync(config, JSON.stringify({
  main: BUNDLE,
  output: EXE,
  disableExperimentalSEAWarning: true,
  assets: Object.fromEntries(WEB_FILES.map((file) => [file, path.join(ROOT, 'web', file)])),
}, null, 1));
execFileSync(process.execPath, ['--build-sea', config], { stdio: 'inherit' });

fs.rmSync(BUNDLE);
fs.rmSync(config);
console.log(`Built ${path.relative(ROOT, EXE)} (${Math.round(fs.statSync(EXE).size / 1024 / 1024)} MB)`);
