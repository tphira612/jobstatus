import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyEmail } from '../src/classify.js';

const statusOf = (subject, text, from = 'careers@acme.example') => classifyEmail({ subject, text, from }).status;

test('recognizes application confirmations', () => {
  assert.equal(statusOf('Thank you for applying', 'We have received your application for Analyst.'), 'received');
  assert.equal(statusOf('Application received', 'Our team will review it shortly.'), 'received');
  assert.equal(statusOf('Your application', 'You have successfully applied to Analyst.'), 'received');
});

test('a conditional mention of an interview is still just a confirmation', () => {
  assert.equal(statusOf('Thanks for applying', 'Thank you for applying. If you are selected for an interview, a recruiter will contact you to schedule a call.'), 'received');
  assert.equal(statusOf('Application submitted', 'Should your qualifications match our needs, we would like to invite you to interview.'), 'received');
});

test('recognizes rejections, even polite ones that thank you for your interest', () => {
  assert.equal(statusOf('Your application', 'Thank you for your interest. We have decided to move forward with other candidates.'), 'rejected');
  assert.equal(statusOf('Update', 'Unfortunately the position has been filled.'), 'rejected');
  assert.equal(statusOf('Update', 'We regret to inform you that we will not be moving forward to the interview stage.'), 'rejected');
  assert.equal(statusOf('Update', 'After review you were not selected for this role.'), 'rejected');
});

test('recognizes interview invitations and says what to do', () => {
  const invite = classifyEmail({ subject: 'Interview', text: 'We would like to invite you to interview. Please share your availability.' });
  assert.equal(invite.status, 'interviewing');
  assert.equal(invite.action, 'Pick an interview time');

  const assessment = classifyEmail({ subject: 'Next step', text: 'The next step is a short coding assessment.' });
  assert.equal(assessment.status, 'interviewing');
  assert.equal(assessment.action, 'Complete the assessment');

  const confirmed = classifyEmail({ subject: 'Interview confirmed', text: 'See you Thursday.' });
  assert.equal(confirmed.status, 'interviewing');
  assert.equal(confirmed.action, '');
});

test('recognizes offers', () => {
  assert.equal(statusOf('Good news', 'We are delighted to extend an offer for the Analyst position.'), 'offer');
  assert.equal(statusOf('Your offer letter', 'Please find your offer letter attached.'), 'offer');
});

test('job alerts and marketing are unrelated', () => {
  assert.equal(statusOf('Acme is hiring: 5 new jobs for you', 'Apply now.'), 'unrelated');
  assert.equal(statusOf('Weekly update', 'New roles posted.', 'jobalerts-noreply@board.example'), 'unrelated');
});

test('returns null when the wording is unclear, so the optional AI step can look', () => {
  assert.equal(statusOf('Voluntary self-identification survey', 'Acme invites applicants to complete an optional survey.'), null);
  assert.equal(statusOf('Quick question', 'Are you open to relocating?'), null);
});
