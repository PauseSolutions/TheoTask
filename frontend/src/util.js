export const iso = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};
export const today = () => iso(new Date());
const at = (s) => new Date(s + 'T12:00:00');
export const addDays = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (s) => Math.round((at(s) - at(today())) / 864e5);
export const fmt = (s) => (s ? at(s).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
export const rel = (n) => (n < 0 ? `seit ${-n} T. überfällig` : n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`);
export const dayLabel = (s) => (s ? `${fmt(s)}, ${rel(diff(s))}` : 'keine');
// Donnerstag der laufenden Woche (Woche beginnt am Montag)
export const thursdayOfWeek = () => addDays(today(), 3 - ((new Date().getDay() + 6) % 7));
export const stamp = (ts) => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

export const STATUS = {
  offen: ['Offen', '#ECEBE6', '#3D434B'],
  gefragt: ['Gefragt', '#E8EFFC', '#1F4E9E'],
  zugesagt: ['Zugesagt', '#E1F0F1', '#0B5258'],
  erledigt: ['Erledigt', '#ECEBE6', '#4F565F'],
};
export const WARN = ['#FFF1E0', '#8A4200'];
export const GREY = ['#ECEBE6', '#3D434B'];
export const BLUE = ['#E8EFFC', '#1F4E9E'];
export const TEAL = ['#E1F0F1', '#0B5258'];
export const PALETTE = [TEAL, BLUE, WARN, ['#F1E8F8', '#6A2C91'], ['#EAF0DA', '#455A12'], GREY];

export const fileLabel = (n) => (n === 1 ? '1 Anhang' : `${n} Anhänge`);
export const fmtSize = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);

// E-Mail-Text aus der Vorlage
export function fillItem(tpl, c) {
  return tpl.item
    .split('{titel}').join(c.title)
    .split('{ansage}').join(fmt(c.announce_date))
    .split('{mailbis}').join(c.mail_by ? fmt(c.mail_by) : '')
    .split('{text}').join(c.note || '')
    .split('\n').filter((l) => l.trim() !== '').join('\n');
}
export const buildMail = (tpl, list) => [tpl.head, list.map((c) => fillItem(tpl, c)).join('\n'), tpl.foot].join('\n\n');
export const annKey = (c) => c.mail_by || c.announce_date || '9999-12-31';
