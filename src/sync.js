// One email check: find candidate emails, match each to an application, classify it, and save the result.
import { classifyEmail } from './classify.js';
import { assignMessages } from './match.js';

/**
 * fetchMessages(applications) returns candidate emails from wherever they live (IMAP, or the demo mailbox).
 * ai(application, message) is optional and only asked about emails the rules couldn't decide.
 */
export async function checkEmail({ db, fetchMessages, ai = null }) {
  const applications = db.rawApplications();
  if (!applications.length) return { checked: 0, added: 0, aiUsed: 0, aiErrors: 0 };
  const messages = await fetchMessages(applications);
  const fresh = messages.filter((message) => !db.hasEmail(message.id));
  let added = 0;
  let aiUsed = 0;
  let aiErrors = 0;

  for (const { application, message } of assignMessages(applications, fresh)) {
    let result = { ...classifyEmail(message), by: 'rules' };
    if (!result.status && ai) {
      try {
        const answer = await ai(application, message);
        aiUsed += 1;
        if (answer) result = { status: answer.status, summary: answer.summary, action: '', by: 'ai' };
      } catch {
        aiErrors += 1;
      }
    }
    if (!result.status) result = { status: 'update', summary: 'Other update', action: '', by: 'rules' };
    // Unrelated emails are remembered without an application, so they aren't read again next time.
    const related = result.status !== 'unrelated';
    db.addEmail({
      id: message.id,
      application_id: related ? application.id : null,
      subject: message.subject,
      sender: message.fromName ? `${message.fromName} <${message.from}>` : message.from,
      date: message.date,
      status: result.status,
      summary: result.summary,
      action: result.action,
      link: message.link || '',
      classified_by: result.by,
    });
    if (related) added += 1;
  }
  return { checked: applications.length, added, aiUsed, aiErrors };
}
