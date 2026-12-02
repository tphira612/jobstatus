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
  // With `target`, only that element is captured, at double resolution so close-ups stay sharp.
  const shoot = async (name, { scheme = 'light', width = 1440, height = 900, prepare, target } = {}) => {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: scheme, deviceScaleFactor: target ? 2 : 1 });
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await page.waitForSelector('.card, tbody tr');
    if (prepare) await prepare(page);
    await page.waitForTimeout(200);
    const file = path.join(OUT, `${name}.png`);
    if (target) await page.locator(target).first().screenshot({ path: file });
    else await page.screenshot({ path: file });
    await page.close();
    console.log(`saved ${name}.png`);
  };

  await shoot('board', {
    prepare: async (page) => {
      await page.evaluate(() => localStorage.setItem('jobstatus.view', 'board'));
      await page.reload();
      await page.waitForSelector('.card');
    },
  });
  await shoot('feature-history', {
    target: '[data-col="offer"] .card',
    prepare: async (page) => {
      await page.click('[data-col="offer"] details summary');
    },
  });
  await shoot('feature-actions', { target: '[data-col="interviewing"]' });
  await shoot('feature-summary', { target: '#summary' });
  await shoot('feature-add', {
    target: '#edit-dialog',
    prepare: async (page) => {
      await page.click('#add');
      await page.fill('[name="company"]', 'Example Co');
      await page.fill('[name="title"]', 'Data Analyst');
      await page.fill('[name="url"]', 'https://careers.example.com/jobs/1234');
      await page.fill('[name="notes"]', 'Referred by a former teammate');
    },
  });
  await shoot('feature-import', {
    target: '#import-dialog',
    prepare: async (page) => {
      await page.click('#import');
      await page.fill('#import-text', 'company,role,applied,notes\nExample Co,Data Analyst,2026-03-05,Referred\nSample Labs,QA Engineer,3/9/2026,\nPlaceholder Inc,Web Developer,Mar 12 2026,Remote');
    },
  });
  await shoot('feature-edit', {
    target: '#edit-dialog',
    height: 1100,
    prepare: async (page) => {
      await page.click('[data-col="rejected"] .card');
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
  await shoot('feature-privacy', {
    target: '#settings-dialog',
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
