import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiPayload, parseAnswer, redact } from '../src/ai.js';
import { applicationsFromCsv, normalizeDate } from '../src/csv.js';
import { openDatabase } from '../src/db.js';
import { demoMailbox, seedDemo } from '../src/demo.js';
import { applicationStatus } from '../src/status.js';
import { checkEmail } from '../src/sync.js';

test('status: the furthest stage wins and a later invitation reopens a rejection', () => {
  assert.equal(applicationStatus([]), 'applied');
  assert.equal(applicationStatus([{ status: 'received', date: '1' }, { status: 'update', date: '2' }]), 'received');
  assert.equal(applicationStatus([{ status: 'interviewing', date: '1' }, { status: 'received', date: '2' }]), 'interviewing');
  assert.equal(applicationStatus([{ status: 'interviewing', date: '1' }, { status: 'rejected', date: '2' }]), 'rejected');
  assert.equal(applicationStatus([{ status: 'rejected', date: '1' }, { status: 'interviewing', date: '2' }]), 'interviewing');
  assert.equal(applicationStatus([{ status: 'received', date: '1' }], 'offer'), 'offer');
});

test('demo mailbox ends up with the expected statuses', async () => {
  const db = openDatabase();
  seedDemo(db);
  const result = await checkEmail({ db, fetchMessages: async () => demoMailbox });
  const byCompany = Object.fromEntries(db.listApplications().map((application) => [application.company, application]));
  assert.equal(byCompany['Bluefin Analytics'].status, 'offer');
  assert.equal(byCompany['Cedar & Pine Software'].status, 'rejected');
  assert.equal(byCompany.Quillmark.status, 'interviewing');
  assert.equal(byCompany.Quillmark.action, 'Complete the assessment');
  assert.equal(byCompany['Orbital Freight'].status, 'received');
  assert.equal(byCompany['Harborlight Health'].status, 'applied');
  assert.equal(byCompany['Tidewater Games'].status, 'interviewing');
  assert.equal(byCompany['Tidewater Games'].action, '');
  assert.equal(byCompany['Lumen Ledger'].status, 'received');
  assert.equal(byCompany['Lumen Ledger'].emails[0].status, 'update');
  assert.equal(byCompany['Brightpath Learning'].status, 'rejected');
  assert.equal(byCompany['Ironbark Data'].status, 'received');
  assert.equal(byCompany['Kestrel Systems'].emails.length, 0, 'the job alert is not filed under Kestrel');
  assert.equal(result.added, demoMailbox.length - 1);

  const again = await checkEmail({ db, fetchMessages: async () => demoMailbox });
  assert.equal(again.added, 0, 'emails already read are skipped');
});

test('the AI step only sees emails the rules could not decide', async () => {
  const db = openDatabase();
  seedDemo(db);
  const asked = [];
  const ai = async (application, message) => {
    asked.push(message.id);
    return { status: 'update', summary: 'Survey invitation' };
  };
  await checkEmail({ db, fetchMessages: async () => demoMailbox, ai });
  assert.deepEqual(asked, ['demo-12']);
  const lumen = db.listApplications().find((application) => application.company === 'Lumen Ledger');
  assert.equal(lumen.emails[0].classified_by, 'ai');
  assert.equal(lumen.emails[0].summary, 'Survey invitation');
});

test('a failing AI step falls back to the rules', async () => {
  const db = openDatabase();
  seedDemo(db);
  const result = await checkEmail({ db, fetchMessages: async () => demoMailbox, ai: async () => { throw new Error('offline'); } });
  assert.equal(result.aiErrors, 1);
  const lumen = db.listApplications().find((application) => application.company === 'Lumen Ledger');
  assert.equal(lumen.emails[0].status, 'update');
});

test('the AI payload is minimal and redacted', () => {
  const payload = aiPayload(
    { company: 'Acme', title: 'Analyst', notes: 'private note', url: 'https://acme.example/job' },
    { from: 'pat@acme.example', fromName: 'Pat Doe', subject: 'Call me at 555-123-4567', text: `Write to pat@acme.example or visit https://acme.example/x. ${'x'.repeat(2000)}` },
  );
  assert.deepEqual(Object.keys(payload).sort(), ['company', 'role', 'sender_domain', 'subject', 'text']);
  assert.equal(payload.sender_domain, 'acme.example');
  assert.ok(!JSON.stringify(payload).includes('pat@'));
  assert.ok(!JSON.stringify(payload).includes('555-123'));
  assert.ok(!JSON.stringify(payload).includes('Pat Doe'));
  assert.ok(payload.text.length <= 600);
  assert.equal(redact('ref 12345678'), 'ref [number]');
});

test('AI answers are validated', () => {
  assert.deepEqual(parseAnswer('Sure: {"status":"rejected","summary":"Not moving forward"}'), { status: 'rejected', summary: 'Not moving forward' });
  assert.equal(parseAnswer('{"status":"hired"}'), null);
  assert.equal(parseAnswer('no json here'), null);
});

test('CSV import reads common column names, quotes and date formats', () => {
  const csv = 'Company,Job Title,Date Applied,Notes\r\n"Acme, Inc.",Analyst,3/5/2026,"said ""hi"""\r\nBeta Co,Engineer,2026-04-01,\r\n,Missing company,,\r\n';
  const { applications, skipped } = applicationsFromCsv(csv);
  assert.equal(applications.length, 2);
  assert.equal(skipped, 1);
  assert.deepEqual(applications[0], { company: 'Acme, Inc.', title: 'Analyst', applied_at: '2026-03-05', url: '', notes: 'said "hi"' });
  assert.equal(normalizeDate('nonsense'), '');
  assert.throws(() => applicationsFromCsv('name,date\nA,B'), /company column/);
});
