// Demo data. Every company, person, address and email here is made up. Domains use the reserved .example suffix.

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days, hour = 10) => {
  const date = new Date(Date.now() - days * DAY_MS);
  date.setHours(hour, 15, 0, 0);
  return date.toISOString();
};
const dateOnly = (days) => daysAgo(days).slice(0, 10);

export const demoApplications = [
  { company: 'Bluefin Analytics', title: 'Data Engineer', applied_at: dateOnly(24), url: 'https://careers.bluefin-analytics.example/jobs/data-engineer' },
  { company: 'Cedar & Pine Software', title: 'Backend Developer', applied_at: dateOnly(21) },
  { company: 'Quillmark', title: 'Full Stack Engineer', applied_at: dateOnly(18) },
  { company: 'Orbital Freight', title: 'Software Engineer, Platform', applied_at: dateOnly(6) },
  { company: 'Harborlight Health', title: 'Frontend Engineer', applied_at: dateOnly(3) },
  { company: 'Tidewater Games', title: 'Gameplay Programmer', applied_at: dateOnly(15) },
  { company: 'Lumen Ledger', title: 'Node.js Developer', applied_at: dateOnly(12) },
  { company: 'Fernway Robotics', title: 'Embedded Software Engineer', applied_at: dateOnly(30) },
  { company: 'Copperleaf Studio', title: 'Web Developer', applied_at: dateOnly(4) },
  { company: 'Kestrel Systems', title: 'Site Reliability Engineer', applied_at: dateOnly(2) },
  { company: 'Brightpath Learning', title: 'Software Engineer II', applied_at: dateOnly(35) },
  { company: 'Ironbark Data', title: 'Python Developer', applied_at: dateOnly(9) },
];

const mail = (id, days, from, fromName, subject, text, hour) => ({ id: `demo-${id}`, date: daysAgo(days, hour), from, fromName, subject, text, link: '' });

export const demoMailbox = [
  mail(1, 24, 'no-reply@bluefin-analytics.example', 'Bluefin Analytics Recruiting', 'We received your application', 'Hi Alex, thank you for applying to the Data Engineer role at Bluefin Analytics. Our team is reviewing your application and will be in touch.'),
  mail(2, 12, 'maya.ortiz@bluefin-analytics.example', 'Maya Ortiz', 'Data Engineer interview', 'Hi Alex, we enjoyed reading your application and would like to invite you to interview with the data platform team. Please share your availability for next week.'),
  mail(3, 2, 'maya.ortiz@bluefin-analytics.example', 'Maya Ortiz', 'Your offer from Bluefin Analytics', 'Hi Alex, we are delighted to extend an offer for the Data Engineer position. Your offer letter is attached. Let us know if you have any questions.', 16),

  mail(4, 21, 'careers@cedarpine.example', 'Cedar & Pine Software', 'Thanks for applying to Cedar & Pine Software', 'We have received your application for Backend Developer.'),
  mail(5, 9, 'careers@cedarpine.example', 'Cedar & Pine Software', 'Your application to Cedar & Pine Software', 'Thank you for your interest in the Backend Developer role. After careful review, we have decided to move forward with other candidates whose experience more closely matches our needs.'),

  mail(6, 17, 'talent@quillmark.example', 'Quillmark Talent', 'Application received: Full Stack Engineer', 'Thanks for applying! We have received your application and will review it shortly.'),
  mail(7, 1, 'talent@quillmark.example', 'Quillmark Talent', 'Next step: Quillmark coding assessment', 'Hi Alex, the next step for the Full Stack Engineer role is a short online assessment. Please complete it within five days.', 9),

  mail(8, 6, 'no-reply@us.greenhouse-mail.example', 'Orbital Freight', 'Thank you for applying to Orbital Freight', 'Thank you for applying for Software Engineer, Platform. If your qualifications match our needs, a recruiter will contact you to schedule a phone screen.', 18),

  mail(9, 13, 'recruiting@tidewatergames.example', 'Tidewater Games Recruiting', 'Gameplay Programmer phone screen', 'Hi Alex, we would love to set up a phone screen. Please use the scheduling link to select a time that works for you.'),
  mail(10, 10, 'recruiting@tidewatergames.example', 'Tidewater Games Recruiting', 'Interview confirmed: Gameplay Programmer', 'Your interview is confirmed for Thursday at 2 PM with the gameplay team.'),

  mail(11, 12, 'jobs@lumenledger.example', 'Lumen Ledger', 'We got your application', 'Thanks for applying to Lumen Ledger. We have received your application for Node.js Developer.', 20),
  mail(12, 11, 'jobs@lumenledger.example', 'Lumen Ledger', 'Voluntary self-identification survey', 'Lumen Ledger invites all applicants to complete an optional, voluntary self-identification survey. Your answers are kept separate from your application.'),

  mail(13, 22, 'hr@fernwayrobotics.example', 'Fernway Robotics', 'Embedded Software Engineer at Fernway Robotics', 'Thank you for your time and interest. Unfortunately the position has been filled, and we will not be proceeding with your application.'),

  mail(14, 4, 'hello@copperleaf.example', 'Copperleaf Studio', 'Thanks for your application', 'Thank you for your application for Web Developer at Copperleaf Studio. We read every one.', 21),

  mail(15, 34, 'people@brightpathlearning.example', 'Brightpath Learning', 'Application received', 'Thank you for applying to Brightpath Learning for Software Engineer II.'),
  mail(16, 27, 'people@brightpathlearning.example', 'Brightpath Learning', 'Interview invitation', 'We would like to invite you to a first round interview. Please share your availability.'),
  mail(17, 14, 'people@brightpathlearning.example', 'Brightpath Learning', 'Final round update', 'Thank you for meeting the team. We regret to inform you that we will not be moving forward with your candidacy.'),

  mail(18, 8, 'careers@ironbarkdata.example', 'Ironbark Data', 'Ironbark Data: application submitted', 'Your application for Python Developer was submitted. Should you be selected for an interview, we will reach out by email.'),

  // Not about any application: a job alert that mentions a company you applied to.
  mail(19, 1, 'jobalerts-noreply@linkedin.example', 'Job alerts', 'Kestrel Systems is hiring: 5 new jobs for you', 'Kestrel Systems and 4 other companies are hiring for roles like Site Reliability Engineer.', 7),
];

/** Fills an empty database with the demo applications. */
export function seedDemo(db) {
  for (const application of demoApplications) db.addApplication(application);
}
