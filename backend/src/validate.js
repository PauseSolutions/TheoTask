// Gemeinsame Prüfungen für Eingaben (API und Backup-Import)
export const isId = (v) => Number.isInteger(v) && v > 0 && v < 2 ** 31;
// Echtes Kalenderdatum: 2026-02-31 ist ungültig (die Datenbank würde es sonst mit einem Serverfehler ablehnen)
export const isDate = (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && y <= 2200 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
export const text = (max) => (v) => (typeof v === 'string' && v.length <= max ? v : undefined);
export const oneOf = (...opts) => (v) => (opts.includes(v) ? v : undefined);
export const nullable = (fn) => (v) => (v === null ? null : fn(v));
export const date = (v) => (isDate(v) ? v : undefined);
export const bool = (v) => (typeof v === 'boolean' ? v : undefined);
export const id = (v) => (isId(v) ? v : undefined);

export const CARD_FIELDS = {
  title: (v) => (typeof v === 'string' && v.trim() && v.length <= 500 ? v.trim() : undefined),
  note: text(200000),
  status: oneOf('offen', 'gefragt', 'erledigt'), // Offen, Nachgefragt, Done
  due_date: nullable(date),
  announce_date: nullable(date),
  event_date: nullable(date),
  event_end: nullable(date),
  mail_by: nullable(date),
  channel: oneOf('Ansage', 'E-Mail und Ansage', 'E-Mail'),
  ref: text(500),
  url: text(2000),
  rubric_id: nullable(id),
  confidential: bool,
  project_id: nullable(id),
  archived: bool,
  done_on: nullable(date),
  converted: bool,
};
export const KINDS = ['task', 'ann', 'agenda', 'article', 'info', 'event'];
// Ein Termin braucht einen Beginn, und das Ende liegt nicht davor
export const eventError = (start, end) => (!start ? 'Ein Termin braucht ein Datum.' : end && end < start ? 'Das Ende liegt vor dem Beginn.' : null);
export const RUBRIC_ICONS = ['list', 'book', 'key', 'shield', 'wallet', 'folder', 'mail', 'people', 'briefcase', 'tag', 'lock', 'calendar', 'megaphone', 'file', 'image', 'link'];
export const ROLES =['Ältester', 'DAG', 'Verkündiger'];
