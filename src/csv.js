// CSV import. Accepts the column names most spreadsheets and job trackers use.

/** Splits CSV text into rows of cells, handling quoted cells with commas, quotes and line breaks. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const input = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') { cell += '"'; i += 1; } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((cells) => cells.some((value) => value.trim()));
}

const HEADERS = {
  company: ['company', 'employer', 'organization', 'organisation', 'company name'],
  title: ['title', 'role', 'position', 'job title', 'job'],
  applied_at: ['applied', 'applied at', 'applied on', 'date applied', 'date', 'application date'],
  url: ['url', 'link', 'job link', 'posting', 'job url'],
  notes: ['notes', 'note', 'comments'],
};

/** Turns 2026-03-05, 3/5/2026 or "Mar 5, 2026" into 2026-03-05. Unreadable dates come back empty. */
export function normalizeDate(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (us) {
    const year = us[3].length === 2 ? `20${us[3]}` : us[3];
    return `${year}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return '';
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
}

/** Reads applications from CSV text. Returns { applications, skipped } where skipped counts rows missing a company or role. */
export function applicationsFromCsv(text) {
  const [header, ...rows] = parseCsv(text);
  if (!header) return { applications: [], skipped: 0 };
  const names = header.map((name) => name.trim().toLowerCase().replace(/[_-]+/g, ' '));
  const column = Object.fromEntries(Object.entries(HEADERS).map(([key, options]) => [key, names.findIndex((name) => options.includes(name))]));
  if (column.company < 0 || column.title < 0) throw new Error('The CSV needs a company column and a role (or title) column.');
  const applications = [];
  let skipped = 0;
  for (const cells of rows) {
    const value = (key) => (column[key] >= 0 ? String(cells[column[key]] || '').trim() : '');
    if (!value('company') || !value('title')) { skipped += 1; continue; }
    applications.push({ company: value('company'), title: value('title'), applied_at: normalizeDate(value('applied_at')), url: value('url'), notes: value('notes') });
  }
  return { applications, skipped };
}
