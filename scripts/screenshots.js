// Takes the README screenshots from demo mode, in a headless browser (no window opens).
// Uses an installed Chrome or Edge through playwright-core: set BROWSER_CHANNEL to "chrome" or "msedge".
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createApp } from '../src/server.js';

const OUT = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'docs', 'screenshots');
const channel = process.env.BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chrome');

const app = createApp({ demo: true });
await app.runCheck();
await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
const url = `http://localhost:${app.server.address().port}/`;

const browser = await chromium.launch({ channel, headless: true });
const errors = [];
try {
  const shoot = async (name, { scheme = 'light', width = 1440, height = 900, prepare } = {}) => {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: 1 });
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await page.waitForSelector('.card, tbody tr');
    if (prepare) await prepare(page);
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, `${name}.png`) });
    await page.close();
    console.log(`saved ${name}.png`);
  };

  await shoot('board', {
    prepare: async (page) => {
      await page.evaluate(() => localStorage.setItem('jobstatus.view', 'board'));
      await page.reload();
      await page.waitForSelector('.card');
      await page.click('[data-col="offer"] details summary');
    },
  });
  await shoot('list', {
    height: 760,
    prepare: async (page) => {
      await page.click('[data-view="list"]');
    },
  });
  await shoot('board-dark', {
    scheme: 'dark',
    prepare: async (page) => {
      await page.click('[data-view="board"]');
    },
  });
  await shoot('settings', {
    width: 1100,
    height: 820,
    prepare: async (page) => {
      await page.click('#open-settings');
    },
  });
} finally {
  await browser.close();
  app.server.close();
}
if (errors.length) {
  console.error(`Browser errors:\n${errors.join('\n')}`);
  process.exitCode = 1;
}
