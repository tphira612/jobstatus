// The stages an application moves through, and how its emails decide which one it is in.

export const STAGES = ['applied', 'received', 'interviewing', 'offer'];
export const STATUSES = [...STAGES, 'rejected'];
export const EMAIL_STATUSES = ['received', 'interviewing', 'offer', 'rejected', 'update'];

export const STATUS_LABELS = {
  applied: 'Applied',
  received: 'Received',
  interviewing: 'Interviewing',
  offer: 'Offer',
  rejected: 'Rejected',
  update: 'Update',
};

/**
 * Works out where an application stands from its emails, oldest first.
 * The furthest stage reached wins, so a survey email never moves it backwards.
 * A rejection ends it, unless a later email invites you back to interview or makes an offer.
 * A status you set by hand always wins.
 */
export function applicationStatus(emails = [], override = null) {
  if (override && STATUSES.includes(override)) return override;
  const ordered = [...emails].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  let stage = 0;
  let rejected = false;
  for (const email of ordered) {
    if (email.status === 'rejected') {
      rejected = true;
      continue;
    }
    const index = STAGES.indexOf(email.status);
    if (index > stage) stage = index;
    if (index >= STAGES.indexOf('interviewing')) rejected = false;
  }
  return rejected ? 'rejected' : STAGES[stage];
}

/** The newest email, when it asks you to do something. Rejected applications never need anything. */
export function pendingAction(emails = [], status) {
  if (status === 'rejected') return null;
  const newest = [...emails].sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  return newest?.action ? newest : null;
}
