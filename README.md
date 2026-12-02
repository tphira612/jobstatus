# JobStatus

A local dashboard for keeping track of job applications. You add the applications you've sent, and JobStatus reads your inbox to find the replies: confirmations, interview invitations, offers and rejections. Each application moves across a board as the emails come in.

It runs on your own computer, opens your mailbox read-only, and doesn't send your email anywhere unless you turn on the optional AI step.

![Board view](docs/screenshots/board.png)

## Features

### Every reply, filed under the right application

Each card keeps the full history of emails about that application, with what each one was and when it came. On Gmail, every email links straight to the conversation.

<img src="docs/screenshots/feature-history.png" alt="An application card with its email history open" width="300">

### Knows when it's your move

The classifier sorts each email into received, interviewing, offer or rejected, and also notices when an email asks you to do something, like taking an assessment or picking an interview time. Those cards get a To do note.

<img src="docs/screenshots/feature-actions.png" alt="Interviewing column with a To do note on a card" width="320">

It handles the tricky wording too. "If you are selected for an interview, we'll contact you" stays a confirmation. "Thank you for your interest, but we've decided to move forward with other candidates" is a rejection. Job alerts that happen to mention a company you applied to are ignored.

### Your search at a glance

Totals across the top show how many applications you have, how many got any reply, and how many are waiting on you.

<img src="docs/screenshots/feature-summary.png" alt="Summary totals: applications, reply rate, interviewing, offers, need you" width="760">

### Board or list

Switch between a board with one column per stage and a list with the latest activity first. Search filters both by company or role.

![List view](docs/screenshots/list.png)

### Add by hand or import a CSV

Add an application in a few seconds, or bring in the spreadsheet you already keep. Common column names and date formats are understood.

<p>
<img src="docs/screenshots/feature-add.png" alt="Add application dialog" width="360">
<img src="docs/screenshots/feature-import.png" alt="Import from CSV dialog" width="440">
</p>

### You have the last word

Open any application to edit it, see its emails, or set the status yourself if an email was misread. A status you set always wins over the emails.

<img src="docs/screenshots/feature-edit.png" alt="Edit dialog with status override and email list" width="380">

### Private by default, with an optional AI step

Rules run on your computer and handle most emails. You can turn on Claude for the few the rules can't decide, and the settings say exactly what gets sent.

<img src="docs/screenshots/feature-privacy.png" alt="Settings: mailbox and the choice of rules only, Claude CLI or Anthropic API" width="440">

### Light and dark

Follows your system setting.

![Dark theme](docs/screenshots/board-dark.png)

### Demo mode

`npm run demo` fills the app with made-up applications and a made-up mailbox, so you can try everything without connecting an account. All the pictures here come from it.

## Getting started

### On Windows

Download `JobStatus.exe` from the [latest release](https://github.com/tphira612/jobstatus/releases/latest) and run it. Nothing needs installing. A small window opens to keep the app running, and the dashboard opens in your browser. Close the window to stop it.

The .exe isn't code-signed, so Windows SmartScreen may warn you the first time. Choose **More info**, then **Run anyway**. To try the demo instead, run `JobStatus.exe --demo` from a terminal.

### From source

You need [Node.js](https://nodejs.org) 22.13 or newer. JobStatus uses Node's built-in SQLite, so there's no database to install.

```sh
npm install
npm run demo     # try it with made-up data at http://localhost:4871
npm start        # your own data at http://localhost:4870
npm test
```

### Connecting your mailbox

JobStatus reads mail over IMAP using an **app password**, which is a separate password your provider creates for one app. Your main password is never used.

- **Gmail:** turn on 2-Step Verification, then create an app password at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
- **Outlook, Yahoo, iCloud, Fastmail:** each has an app password page in its security settings.

Open **Settings**, enter your address and the app password, and press **Connect**. JobStatus logs in once to check the password works before saving anything. The IMAP server is filled in for common providers; for others, enter it yourself.

Then press **Check email** whenever you want to look for new replies.

### Importing a CSV

**Import CSV** takes a file with a `company` column and a `role` (or `title`) column. It also reads `applied` (or `date applied`), `url` and `notes` if they're there. Dates can be `2026-03-05`, `3/5/2026` or `Mar 5, 2026`.

```csv
company,role,applied,notes
Example Co,Data Analyst,2026-03-05,Referred by a friend
```

## Security and privacy

Your job search is personal, so JobStatus keeps it on your machine.

The server listens on `127.0.0.1`, so other devices on your network can't reach it. Your applications and emails are stored in a SQLite file on your computer (`data/jobstatus.db` when run from source, `%LOCALAPPDATA%\JobStatus` for the .exe).

The mailbox is read-only. Folders are opened with IMAP `EXAMINE`, which can't change anything, and messages are fetched with `BODY.PEEK`, so emails you haven't opened stay unread. Nothing is moved, deleted, labeled or sent.

On Windows the app password is encrypted with DPAPI before it's written to disk. DPAPI ties the encryption to your Windows user account, so the saved file is useless if it's copied to another account or computer. The password is never sent back to the browser. On macOS and Linux nothing is saved, and you set `JOBSTATUS_IMAP_PASSWORD` in the environment instead.

There's no telemetry. The app only talks to your mail server and, if you turn it on, the AI step. The page loads no outside scripts, fonts or images, and a Content Security Policy blocks them.

The server only answers requests addressed to `localhost`, which blocks DNS rebinding attacks, and changes must be sent as JSON from the app's own page, so another website you visit can't submit forms to it.

**Disconnect** in Settings deletes the saved login, and deleting the data folder removes everything.

### What the optional AI step sends

The rules handle most emails. When one doesn't match any rule, JobStatus files it as "Update" unless you've turned on an AI step in Settings:

- **Claude CLI:** uses the `claude` command if you have [Claude Code](https://docs.anthropic.com/en/docs/claude-code) installed and signed in. It runs with no tools and no saved session.
- **Anthropic API:** set `ANTHROPIC_API_KEY` in the environment before starting. The key is read from the environment and never saved.

For each unclear email, it sends only:

- the role and company as you entered them
- the email's subject
- the sender's domain (not their name or address)
- the first 600 characters of the body

Email addresses, phone numbers, links and long numbers are removed from the subject and body first. Your notes, job links, other emails and mailbox address are never sent. You can read exactly what's built in `aiPayload` in [`src/ai.js`](src/ai.js), and `test/pipeline.test.js` checks it.

## How it works

1. **Search.** For each application, JobStatus asks the mail server for messages since the day before you applied that mention the company name. On Gmail it searches All Mail, so archived replies are found too.
2. **Match.** Each email gets a score for each application ([`src/match.js`](src/match.js)). The sender's domain counts most, then the company name in the sender name or subject, then the body. Mentions of the role add a little. Emails from job boards are pushed down so alerts don't match. Each email goes to the single best application.
3. **Classify.** The rules in [`src/classify.js`](src/classify.js) check for offers first, then rejections, then interviews, then confirmations. Sentences like "if you're selected" are left out before looking for interview wording.
4. **Decide the status.** An application shows the furthest stage it has reached, so a survey email after an interview doesn't move it back. A rejection ends it, unless a later email invites you to interview again. A status you set by hand always wins.

Emails that have already been read are skipped on later checks.

## Project layout

```
src/
  cli.js          npm start entry point
  exe.js          Windows .exe entry point
  server.js       local web server and API
  match.js        which application an email is about
  classify.js     rules-based classifier
  ai.js           optional AI step and its redaction
  mailbox.js      read-only IMAP access
  credentials.js  encrypted password storage
  db.js           SQLite storage
  status.js       how emails add up to a status
  csv.js          CSV import
  demo.js         made-up demo data
web/              the page (plain HTML, CSS and JavaScript)
test/             node:test suites
scripts/          screenshot and .exe build scripts
```

There's no build step and no front-end framework. The only runtime dependencies are [ImapFlow](https://github.com/postalsys/imapflow) and [Mailparser](https://github.com/nodemailer/mailparser).

## Tests

```sh
npm test
```

The tests cover matching (domains, hiring platforms, job alerts, dates, ties), classification (including conditional and polite-rejection wording), how statuses add up, the full pipeline against the demo mailbox, what the AI step is allowed to see, CSV parsing, and the server's request checks.

## Screenshots

The screenshots above come from demo mode. To retake them:

```sh
npm run screenshots
```

This starts the demo in memory and captures it with a headless browser through `playwright-core`, using your installed Edge on Windows or Chrome elsewhere (set `BROWSER_CHANNEL` to pick).

## Building the .exe

```sh
npm run build:exe
```

This bundles the app with esbuild and packs it into a copy of Node using Node's [single executable application](https://nodejs.org/api/single-executable-applications.html) support, with the page files stored inside. The result is `dist/JobStatus.exe`. Most of its size is the Node runtime itself.

## License

MIT
