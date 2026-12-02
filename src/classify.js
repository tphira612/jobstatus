// Rules-only email classifier. It runs on your computer and needs no AI.
// It returns a status when the wording is clear, and null when it isn't sure.

const ALERT_SUBJECT = /\b(job alert|jobs? (you may|you might|for you|matching|similar)|recommended jobs?|new jobs?\b|is hiring|are hiring|top picks|newsletter|webinar|talent community digest)/i;
const ALERT_SENDER = /^(jobalerts?|alerts?|jobs-listings|newsletter|marketing|digest)[-.@]/i;

const OFFER = [
  /\b(pleased|happy|excited|delighted|thrilled) to (extend|offer|make)\b[^.]{0,60}\boffer\b/i,
  /\b(extend|make) (you )?(an|a formal|a verbal) offer\b/i,
  /\boffer letter\b/i,
  /\boffer of employment\b/i,
];

const REJECTED = [
  /\bnot (to )?(be )?(moving|move) forward\b/i,
  /\b(move|moving|proceed|proceeding|go|going) forward with (other|another) (candidates?|applicants?)\b/i,
  /\b(pursue|pursuing|proceed with) other (candidates|applicants)\b/i,
  /\bdecided (not to|to not) (proceed|move forward|progress)\b/i,
  /\b(will|won't|will not|cannot|can't) (not )?(be )?(proceeding|progressing|advancing)\b/i,
  /\bposition has (been|now been) filled\b/i,
  /\bnot (been )?selected\b/i,
  /\bno longer (being )?(considered|under consideration)\b/i,
  /\bregret to (inform|let you know)\b/i,
  /\bother (candidates|applicants) whose (experience|qualifications|background)\b/i,
  /\bunable to offer you\b/i,
];

const ASSESSMENT = /\b(coding|technical|online|skills?) (assessment|challenge|exercise|test)\b|\btake[- ]home\b/i;
const SCHEDULE = /\b(your availability|select a time|pick a time|book a time|choose a time|scheduling link|schedule (a|an|your|the|some)\b[^.]{0,30}\b(call|chat|interview|screen|time|conversation))/i;
const INTERVIEW = [
  /\b(invite|invitation|like to|love to|want to|happy to)\b[^.]{0,50}\b(interview|phone screen|chat|call|conversation|speak with you|meet you)\b/i,
  /\b(next|first|second|final) (step|round|stage)s?\b[^.]{0,60}\b(interview|call|conversation|chat|screen)\b/i,
  /\binterview (is )?(confirmed|scheduled|invitation|request)\b/i,
  SCHEDULE,
  ASSESSMENT,
];

const RECEIVED = [
  /\b(received|receipt of|reviewing) your application\b/i,
  /\bthank(s| you) for (applying|your application|submitting your application)\b/i,
  /\bapplication (has been |was )?(received|submitted)\b/i,
  /\bwe('ve| have) (received|got) your\b/i,
  /\byou('ve| have) (successfully )?applied\b/i,
];

// Sentences like "if you are selected for an interview" are about a future that may not happen.
const CONDITIONAL = /\b(if|should|once|whether)\b[^.!?]{0,80}\b(selected|match|matches|qualified|qualifications|move forward|proceed|shortlisted|fit)\b/i;
const withoutConditionals = (text) => text.split(/(?<=[.!?])\s+/).filter((sentence) => !CONDITIONAL.test(sentence)).join(' ');

const anyMatch = (patterns, text) => patterns.some((pattern) => pattern.test(text));

/**
 * Reads one email and returns { status, summary, action }.
 * status is offer, rejected, interviewing, received or unrelated, or null when the rules can't tell.
 */
export function classifyEmail(message) {
  const subject = String(message.subject || '');
  const sender = String(message.from || '');
  const text = `${subject}. ${String(message.text || '')}`.replace(/\s+/g, ' ');
  const firm = withoutConditionals(text);

  if (ALERT_SUBJECT.test(subject) || ALERT_SENDER.test(sender)) {
    return { status: 'unrelated', summary: 'Job alert or marketing', action: '' };
  }
  if (anyMatch(OFFER, firm)) return { status: 'offer', summary: 'Job offer', action: 'Reply to the offer' };
  if (anyMatch(REJECTED, text)) return { status: 'rejected', summary: 'Not moving forward', action: '' };
  if (anyMatch(INTERVIEW, firm)) {
    if (ASSESSMENT.test(firm)) return { status: 'interviewing', summary: 'Assessment invitation', action: 'Complete the assessment' };
    if (SCHEDULE.test(firm)) return { status: 'interviewing', summary: 'Interview invitation', action: 'Pick an interview time' };
    return { status: 'interviewing', summary: 'Interview update', action: '' };
  }
  if (anyMatch(RECEIVED, text)) return { status: 'received', summary: 'Application received', action: '' };
  return { status: null, summary: '', action: '' };
}
