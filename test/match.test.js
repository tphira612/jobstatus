import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MATCH_THRESHOLD, assignMessages, companyCore, matchScore } from '../src/match.js';

const app = (id, company, title, applied_at = '2026-03-01') => ({ id, company, title, applied_at });
const msg = (fields) => ({ id: 'm1', date: '2026-03-05T10:00:00Z', from: '', fromName: '', subject: '', text: '', ...fields });

test('company names lose legal suffixes and a leading "the"', () => {
  assert.equal(companyCore('The Bluefin Analytics, Inc.'), 'bluefin analytics');
  assert.equal(companyCore('Acme Holdings LLC'), 'acme');
  assert.equal(companyCore('Cedar & Pine Software'), 'cedar and pine software');
});

test('the sender domain alone is enough to match', () => {
  const score = matchScore(app(1, 'Bluefin Analytics', 'Engineer'), msg({ from: 'no-reply@bluefin-analytics.example' }));
  assert.ok(score >= MATCH_THRESHOLD, `score ${score}`);
});

test('a hiring platform email matches on the company name in the subject', () => {
  const score = matchScore(app(1, 'Orbital Freight', 'Engineer'), msg({ from: 'no-reply@us.greenhouse-mail.example', fromName: 'Orbital Freight', subject: 'Thank you for applying to Orbital Freight' }));
  assert.ok(score >= MATCH_THRESHOLD, `score ${score}`);
});

test('a passing mention in the body is not enough', () => {
  const score = matchScore(app(1, 'Quillmark', 'Engineer'), msg({ from: 'news@techdigest.example', subject: 'This week in tech', text: 'Quillmark raised a round.' }));
  assert.ok(score < MATCH_THRESHOLD, `score ${score}`);
});

test('job board alerts never match', () => {
  const score = matchScore(app(1, 'Kestrel Systems', 'SRE'), msg({ from: 'jobalerts-noreply@linkedin.example', subject: 'Kestrel Systems is hiring', text: 'Kestrel Systems and others are hiring.' }));
  assert.equal(score, 0);
});

test('emails from before you applied are ignored', () => {
  const score = matchScore(app(1, 'Bluefin Analytics', 'Engineer', '2026-03-10'), msg({ from: 'hr@bluefin-analytics.example', date: '2026-02-01T10:00:00Z' }));
  assert.equal(score, 0);
});

test('word boundaries stop short names matching inside other words', () => {
  const score = matchScore(app(1, 'Ion', 'Engineer'), msg({ from: 'hr@other.example', fromName: 'Region Hiring', subject: 'Your application to Regional Bank' }));
  assert.ok(score < MATCH_THRESHOLD, `score ${score}`);
});

test('each email goes to one application, preferring the one whose role it names', () => {
  const applications = [app(1, 'Acme', 'Data Analyst', '2026-02-01'), app(2, 'Acme', 'Platform Engineer', '2026-01-15')];
  const [result] = assignMessages(applications, [msg({ from: 'jobs@acme.example', subject: 'Platform Engineer interview' })]);
  assert.equal(result.application.id, 2);
});

test('with two equal matches the most recent application wins', () => {
  const applications = [app(1, 'Acme', 'Analyst', '2026-01-01'), app(2, 'Acme', 'Engineer', '2026-02-01')];
  const [result] = assignMessages(applications, [msg({ from: 'jobs@acme.example', subject: 'Thanks for applying' })]);
  assert.equal(result.application.id, 2);
});

test('duplicate emails are only assigned once', () => {
  const results = assignMessages([app(1, 'Acme', 'Analyst')], [msg({ from: 'jobs@acme.example' }), msg({ from: 'jobs@acme.example' })]);
  assert.equal(results.length, 1);
});
