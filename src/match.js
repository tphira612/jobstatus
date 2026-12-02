// Decides which application an email is about. Pure functions, so they are easy to test.

const COMPANY_SUFFIX = /[,.]?\s+(inc|incorporated|llc|ltd|limited|corp|corporation|co|company|gmbh|plc|group|holdings)\.?$/i;
const ATS_DOMAINS = /(greenhouse|lever|workday|myworkday|ashbyhq|smartrecruiters|icims|jobvite|bamboohr|workable|recruitee|teamtailor|breezy)[\w-]*\./i;
const ALERT_SENDERS = /(linkedin|indeed|ziprecruiter|glassdoor|monster|dice|wellfound)\./i;
const DAY_MS = 24 * 60 * 60 * 1000;
export const MATCH_THRESHOLD = 3;

const squash = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const words = (text) => String(text || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

/** "The Bluefin Analytics, Inc." becomes "bluefin analytics", the form emails use. */
export function companyCore(company) {
  let name = String(company || '').trim().replace(/^the\s+/i, '');
  while (COMPANY_SUFFIX.test(name)) name = name.replace(COMPANY_SUFFIX, '');
  return words(name);
}

/** The words worth searching a mailbox for. */
export const searchTerm = (company) => companyCore(company);

export const domainOf = (address) => String(address || '').toLowerCase().split('@')[1] || '';

/**
 * Scores how likely an email is about an application. 0 means not at all.
 * The sender's domain is the strongest sign, then the company name in the sender name or subject, then the body.
 */
export function matchScore(application, message) {
  const core = companyCore(application.company);
  if (!core) return 0;
  const applied = new Date(application.applied_at).getTime();
  const sent = new Date(message.date).getTime();
  // Replies can't come before you applied. A day of slack covers time zones.
  if (!Number.isNaN(applied) && !Number.isNaN(sent) && sent < applied - DAY_MS) return 0;

  const compact = squash(core);
  const firstWord = core.split(' ')[0];
  const domain = domainOf(message.from);
  const fromName = words(message.fromName);
  const subject = words(message.subject);
  const body = words(message.text);
  const has = (haystack) => ` ${haystack} `.includes(` ${core} `);

  let score = 0;
  const labels = domain.split('.').slice(0, -1);
  if (squash(labels.join('')).includes(compact) || (firstWord.length >= 5 && labels.some((label) => squash(label).startsWith(firstWord)))) score += 3;
  if (has(fromName)) score += 2;
  if (has(subject)) score += 2;
  if (has(body)) score += 1;
  const title = words(application.title);
  if (title && (subject.includes(title) || body.includes(title))) score += 1;
  if (ATS_DOMAINS.test(domain) && (has(subject) || has(body))) score += 1;
  if (ALERT_SENDERS.test(domain)) score -= 4;
  return Math.max(0, score);
}

/**
 * Gives each email to the one application it best fits.
 * Ties go to the application whose title the email mentions, then to the most recent one applied to before the email.
 * Returns [{ application, message, score }].
 */
export function assignMessages(applications, messages) {
  const results = [];
  const seen = new Set();
  for (const message of messages) {
    if (seen.has(message.id)) continue;
    seen.add(message.id);
    let best = null;
    for (const application of applications) {
      const score = matchScore(application, message);
      if (score < MATCH_THRESHOLD) continue;
      if (!best || score > best.score || (score === best.score && String(application.applied_at) > String(best.application.applied_at))) {
        best = { application, message, score };
      }
    }
    if (best) results.push(best);
  }
  return results;
}
