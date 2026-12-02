import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../src/server.js';

let server;
let base;

before(async () => {
  const app = createApp({ demo: true });
  await app.runCheck();
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('demo state lists the made-up applications', async () => {
  const state = await (await fetch(`${base}/api/state`)).json();
  assert.equal(state.demo, true);
  assert.equal(state.applications.length, 12);
  assert.ok(!JSON.stringify(state).includes('secret'));
});

test('requests for other host names are refused', async () => {
  const { request } = await import('node:http');
  const status = await new Promise((resolve, reject) => {
    request(`${base}/api/state`, { headers: { host: 'attacker.example' } }, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject).end();
  });
  assert.equal(status, 403);
});

test('changes must be JSON from this origin', async () => {
  const form = await fetch(`${base}/api/applications`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'company=x&title=y' });
  assert.equal(form.status, 415);
  const crossSite = await fetch(`${base}/api/applications`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://attacker.example' }, body: '{"company":"x","title":"y"}' });
  assert.equal(crossSite.status, 403);
  const ok = await fetch(`${base}/api/applications`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"company":"Example Co","title":"Analyst"}' });
  assert.equal(ok.status, 200);
});

test('demo mode will not connect a real mailbox', async () => {
  const response = await fetch(`${base}/api/mailbox/connect`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"email":"a@b.example","password":"x"}' });
  assert.equal(response.status, 400);
});
