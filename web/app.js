const $ = (selector) => document.querySelector(selector);
const COLUMNS = [['applied', 'Applied'], ['received', 'Received'], ['interviewing', 'Interviewing'], ['offer', 'Offer'], ['rejected', 'Rejected']];
const LABELS = { applied: 'Applied', received: 'Received', interviewing: 'Interviewing', offer: 'Offer', rejected: 'Rejected', update: 'Update' };

let state = null;
let view = remembered('view') || 'board';
let editing = null;

function remembered(key) {
  try { return localStorage.getItem(`jobstatus.${key}`); } catch { return null; }
}
function remember(key, value) {
  try { localStorage.setItem(`jobstatus.${key}`, value); } catch { /* Private windows can refuse storage. */ }
}

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function shortDate(iso) {
  if (!iso) return '';
  const date = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function ago(iso) {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).getTime()) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

async function api(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { 'content-type': 'application/json' }, body: options.body ? JSON.stringify(options.body) : undefined });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

let toastTimer;
function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 4000);
}

const safeLink = (link) => (/^https:\/\/mail\.google\.com\//.test(link || '') ? link : '');

function emailList(emails) {
  return `<ol class="emails">${emails.map((email) => `<li>
    <div class="email-top"><span class="pill ${esc(email.status)}">${esc(LABELS[email.status] || email.status)}</span><time>${esc(shortDate(email.date))}</time>${email.classified_by === 'ai' ? '<span class="tag" title="Read by the optional AI step">AI</span>' : ''}${safeLink(email.link) ? `<a href="${esc(email.link)}" target="_blank" rel="noopener">Open</a>` : ''}</div>
    <b>${esc(email.summary)}</b><small>${esc(email.subject)}</small><small>${esc(email.sender)}</small>
  </li>`).join('')}</ol>`;
}

function card(application) {
  const latest = application.emails[0];
  const headline = latest ? latest.summary : 'No replies yet';
  const when = latest ? `${shortDate(latest.date)} · ${ago(latest.date)}` : `Applied ${shortDate(application.applied_at)} · ${ago(application.applied_at)}`;
  return `<article class="card" data-id="${application.id}" tabindex="0" aria-label="${esc(`${application.title} at ${application.company}`)}">
    <header><span class="avatar" aria-hidden="true">${esc(application.company.trim().charAt(0).toUpperCase())}</span>
      <div class="who"><b>${esc(application.title)}</b><small>${esc(application.company)}</small></div>
      <span class="pill ${application.status}">${LABELS[application.status]}</span></header>
    ${application.action ? `<p class="action"><b>To do</b> ${esc(application.action)}</p>` : ''}
    <div class="latest"><span>${esc(headline)}</span><small>${esc(when)}</small></div>
    ${application.emails.length ? `<details><summary>${application.emails.length} email${application.emails.length === 1 ? '' : 's'}</summary>${emailList(application.emails)}</details>` : ''}
  </article>`;
}

function row(application) {
  const latest = application.emails[0];
  return `<tr data-id="${application.id}" tabindex="0">
    <td><b>${esc(application.company)}</b></td><td>${esc(application.title)}</td>
    <td><span class="pill ${application.status}">${LABELS[application.status]}</span></td>
    <td>${esc(latest?.summary || 'No replies yet')}${application.action ? `<small class="action-inline">To do: ${esc(application.action)}</small>` : ''}</td>
    <td>${esc(shortDate(application.applied_at))}</td><td>${esc(latest ? ago(latest.date) : '')}</td>
  </tr>`;
}

function filtered() {
  const query = $('#search').value.trim().toLowerCase();
  const list = state.applications.filter((application) => !query || `${application.company} ${application.title}`.toLowerCase().includes(query));
  const latest = (application) => application.emails[0]?.date || application.applied_at;
  return list.sort((a, b) => String(latest(b)).localeCompare(String(latest(a))));
}

function render() {
  const { mailbox, demo, applications } = state;
  $('#demo-banner').hidden = !demo;
  document.body.classList.toggle('is-demo', demo);
  $('#mail-state').textContent = mailbox.connected
    ? `${mailbox.email}${mailbox.lastSync ? ` · checked ${ago(mailbox.lastSync)}` : ''}${mailbox.lastError ? ` · last check failed: ${mailbox.lastError}` : ''}`
    : 'No mailbox connected. Open Settings to connect one.';
  $('#check').disabled = !mailbox.connected || mailbox.checking;

  const count = (status) => applications.filter((application) => application.status === status).length;
  const waiting = applications.filter((application) => application.action).length;
  const replied = applications.filter((application) => application.status !== 'applied').length;
  $('#summary').innerHTML = [
    ['Applications', applications.length],
    ['Reply rate', applications.length ? `${Math.round((replied / applications.length) * 100)}%` : '0%'],
    ['Interviewing', count('interviewing')],
    ['Offers', count('offer')],
    ['Need you', waiting],
  ].map(([label, value]) => `<div class="stat"><small>${label}</small><b>${value}</b></div>`).join('');

  document.querySelectorAll('[data-view]').forEach((button) => button.classList.toggle('active', button.dataset.view === view));
  const list = filtered();
  const main = $('#applications');
  main.className = view;
  if (!applications.length) {
    main.innerHTML = '<p class="empty">No applications yet. Add one, or import a CSV from your spreadsheet.</p>';
  } else if (view === 'board') {
    main.innerHTML = COLUMNS.map(([key, label]) => {
      const cards = list.filter((application) => application.status === key);
      return `<section class="column" data-col="${key}"><h2>${label}<span>${cards.length}</span></h2>${cards.map(card).join('') || '<p class="empty">None</p>'}</section>`;
    }).join('');
  } else {
    main.innerHTML = `<table><thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Latest</th><th>Applied</th><th>Updated</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table>`;
  }
}

async function refresh() {
  state = await api('/api/state');
  render();
}

function showError(id, error) {
  const box = $(id);
  box.textContent = error ? error.message : '';
  box.hidden = !error;
}

function openEditor(application = null) {
  editing = application;
  const form = $('#edit-form');
  form.reset();
  $('#edit-heading').textContent = application ? `${application.title} at ${application.company}` : 'Add application';
  for (const name of ['company', 'title', 'applied_at', 'url', 'notes']) form.elements[name].value = application?.[name] || '';
  if (!application) form.elements.applied_at.value = new Date().toISOString().slice(0, 10);
  form.elements.status_override.value = application?.status_override || '';
  $('#override-field').hidden = !application;
  $('#delete').hidden = !application;
  $('#edit-emails').innerHTML = application?.emails.length ? `<h3>Emails</h3>${emailList(application.emails)}` : '';
  showError('#edit-error', null);
  $('#edit-dialog').showModal();
}

$('#edit-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(event.target));
  try {
    if (editing) await api(`/api/applications/${editing.id}`, { method: 'PATCH', body: fields });
    else await api('/api/applications', { method: 'POST', body: fields });
    $('#edit-dialog').close();
    await refresh();
  } catch (error) {
    showError('#edit-error', error);
  }
});

$('#delete').addEventListener('click', async () => {
  if (!editing || !confirm(`Delete ${editing.title} at ${editing.company} and its emails from JobStatus? Your mailbox is not touched.`)) return;
  await api(`/api/applications/${editing.id}`, { method: 'DELETE' });
  $('#edit-dialog').close();
  await refresh();
});

$('#applications').addEventListener('click', (event) => {
  if (event.target.closest('summary, a, details')) return;
  const target = event.target.closest('[data-id]');
  if (target) openEditor(state.applications.find((application) => application.id === Number(target.dataset.id)));
});
$('#applications').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !event.target.matches('[data-id]')) return;
  openEditor(state.applications.find((application) => application.id === Number(event.target.dataset.id)));
});

$('#add').addEventListener('click', () => openEditor());
$('#search').addEventListener('input', render);
document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
  view = button.dataset.view;
  remember('view', view);
  render();
}));
document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => button.closest('dialog').close()));

$('#check').addEventListener('click', async () => {
  $('#check').disabled = true;
  $('#check').textContent = 'Checking…';
  try {
    const { checked, added, aiUsed, aiErrors } = await api('/api/check', { method: 'POST' });
    toast(`Checked ${checked} application${checked === 1 ? '' : 's'}. ${added} new email${added === 1 ? '' : 's'}.${aiUsed ? ` AI read ${aiUsed}.` : ''}${aiErrors ? ` AI failed on ${aiErrors}.` : ''}`);
  } catch (error) {
    toast(error.message);
  } finally {
    $('#check').textContent = 'Check email';
    await refresh();
  }
});

$('#import').addEventListener('click', () => {
  $('#import-form').reset();
  showError('#import-error', null);
  $('#import-dialog').showModal();
});
$('#import-file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (file) $('#import-text').value = await file.text();
});
$('#import-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const { imported, skipped } = await api('/api/import', { method: 'POST', body: { csv: $('#import-text').value } });
    $('#import-dialog').close();
    toast(`Imported ${imported} application${imported === 1 ? '' : 's'}${skipped ? `, skipped ${skipped} without a company or role` : ''}.`);
    await refresh();
  } catch (error) {
    showError('#import-error', error);
  }
});

function renderSettings() {
  const { mailbox, settings, demo } = state;
  $('#mailbox-connected').hidden = !mailbox.connected;
  $('#mailbox-setup').hidden = mailbox.connected;
  $('#mailbox-line').textContent = demo ? 'Reading the made-up demo mailbox.' : `Connected to ${mailbox.email} on ${mailbox.host}.`;
  $('#disconnect').hidden = demo;
  document.querySelectorAll('[name="aiMode"]').forEach((input) => { input.checked = input.value === settings.aiMode; });
  showError('#settings-error', null);
}
$('#open-settings').addEventListener('click', () => {
  renderSettings();
  $('#settings-dialog').showModal();
});
$('#connect').addEventListener('click', async () => {
  $('#connect').disabled = true;
  try {
    await api('/api/mailbox/connect', { method: 'POST', body: { email: $('#mail-email').value, password: $('#mail-password').value, host: $('#mail-host').value } });
    $('#mail-password').value = '';
    await refresh();
    renderSettings();
    toast('Mailbox connected. Press Check email to read replies.');
  } catch (error) {
    showError('#settings-error', error);
  } finally {
    $('#connect').disabled = false;
  }
});
$('#disconnect').addEventListener('click', async () => {
  await api('/api/mailbox/disconnect', { method: 'POST' });
  await refresh();
  renderSettings();
});
document.querySelectorAll('[name="aiMode"]').forEach((input) => input.addEventListener('change', async () => {
  try {
    await api('/api/settings', { method: 'POST', body: { aiMode: input.value } });
    await refresh();
    showError('#settings-error', null);
  } catch (error) {
    renderSettings();
    showError('#settings-error', error);
  }
}));

refresh().catch((error) => toast(error.message));
