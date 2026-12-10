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
export const WEEKDAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
// Tag der Zusammenkunft in der laufenden Woche (Woche beginnt am Montag); day: 0 = Sonntag ... 6 = Samstag
export const meetingOfWeek = (day = 4) => addDays(today(), ((day + 6) % 7) - ((new Date().getDay() + 6) % 7));
// Sonntag der laufenden Woche: alles bis dahin ist "diese Woche" (oder überfällig), danach "später"
export const endOfWeek = () => addDays(today(), 6 - ((new Date().getDay() + 6) % 7));
// Die nächsten Zusammenkünfte ab heute (heute zählt mit)
export const nextMeetings = (day = 4, n = 4) => { const first = addDays(today(), (day - new Date().getDay() + 7) % 7); return Array.from({ length: n }, (_, i) => addDays(first, 7 * i)); };
export const fmtShort = (s) => (s ? at(s).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' }).replace(',', '') : '');
export const daysUntilMonday = () => { const d = (new Date().getDay() + 6) % 7; return 7 - d; };
export const addMonths = (s, m) => {
  const d = at(s);
  const y = d.getFullYear() + Math.floor((d.getMonth() + m) / 12);
  const mo = (((d.getMonth() + m) % 12) + 12) % 12;
  const last = new Date(y, mo + 1, 0).getDate();
  return iso(new Date(y, mo, Math.min(d.getDate(), last), 12));
};
// Restzeit bis zu einem Enddatum: "noch 3 Monate und 12 Tage"
export function remaining(end) {
  if (!end) return null;
  const n = diff(end);
  if (n < 0) return { text: `seit ${-n} ${-n === 1 ? 'Tag' : 'Tagen'} abgelaufen`, warn: true };
  if (n === 0) return { text: 'endet heute', warn: true };
  const t = today();
  let months = (at(end).getFullYear() - at(t).getFullYear()) * 12 + (at(end).getMonth() - at(t).getMonth());
  if (months > 0 && addMonths(t, months) > end) months -= 1;
  months = Math.max(0, months);
  const days = n - (months ? diff(addMonths(t, months)) : 0);
  const parts = [];
  if (months) parts.push(`${months} ${months === 1 ? 'Monat' : 'Monate'}`);
  if (days || !months) parts.push(`${days} ${days === 1 ? 'Tag' : 'Tage'}`);
  return { text: `noch ${parts.join(' und ')}`, warn: n <= 14 };
}
export function ago(ts) {
  const d = Math.floor((Date.now() - new Date(ts).getTime()) / 864e5);
  if (d <= 0) return 'heute';
  if (d === 1) return 'gestern';
  if (d < 14) return `vor ${d} Tagen`;
  if (d < 60) return `vor ${Math.floor(d / 7)} Wochen`;
  return `vor ${Math.floor(d / 30)} Monaten`;
}
// Lesbarer Titel aus einem Link: "wol.jw.org · Ermunternde Hirtenbesuche"
export function prettyTitle(t) {
  if (!/^https?:\/\//.test(t)) return t;
  try {
    const u = new URL(t);
    const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '').replace(/[-_]+/g, ' ').trim();
    const nice = last ? last[0].toUpperCase() + last.slice(1) : '';
    return nice ? `${u.hostname.replace(/^www\./, '')} · ${nice}` : u.hostname.replace(/^www\./, '');
  } catch { return t; }
}
export const stamp = (ts) => new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

export const STATUS = {
  offen: ['Offen', '#ECEBE6', '#3D434B'],
  gefragt: ['Nachgefragt', '#E8EFFC', '#1F4E9E'],
  erledigt: ['Done', '#E1F0F1', '#0B5258'],
};
export const WARN = ['#FFF1E0', '#8A4200'];
export const GREY = ['#ECEBE6', '#3D434B'];
export const BLUE = ['#E8EFFC', '#1F4E9E'];
export const TEAL = ['#E1F0F1', '#0B5258'];
export const PALETTE = [TEAL, BLUE, WARN, ['#F1E8F8', '#6A2C91'], ['#EAF0DA', '#455A12'], GREY];

export const fileLabel = (n) => (n === 1 ? '1 Anhang' : `${n} Anhänge`);
export const fmtSize = (b) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);

export const annKey = (c) => c.announce_date || '9999-12-31';

// Teilaufgaben (Schritte): der erste offene Schritt ist dran. Wer dran ist, bestimmt, wo die Aufgabe auftaucht.
export const currentStep = (c) => (c.subtasks || []).find((s) => !s.done) || null;
export const stepInfo = (c) => {
  const st = c.subtasks || [];
  if (!st.length) return null;
  const i = st.findIndex((s) => !s.done);
  return { total: st.length, done: st.filter((s) => s.done).length, current: i < 0 ? null : st[i], index: i < 0 ? st.length : i, all: i < 0 };
};
export const taskPeople = (c) => { const cur = currentStep(c); return cur && cur.person_ids.length ? cur.person_ids : c.person_ids; };

// Diskret-Modus: vertrauliche Aufgaben zeigen in Übersichten keinen Titel, keine Notiz, keine Schritte, nur Person und Frist
export const isHidden = (c, discreet) => !!discreet && c.kind === 'task' && !!c.confidential;
export const HIDDEN_TITLE = 'Vertraulich';

// Suche auf der aktuellen Seite: Titel, Notiz, Bezug, Link und Namen der Beteiligten. Verborgene vertrauliche Aufgaben bleiben unauffindbar.
export const cardMatches = (c, q, people = [], discreet = false) => {
  const t = (q || '').trim().toLowerCase();
  if (!t) return true;
  if (isHidden(c, discreet)) return false;
  const names = [...(c.person_ids || []), ...(c.subtasks || []).flatMap((s) => s.person_ids || [])].map((id) => people.find((p) => p.id === id)?.name || '').join(' ');
  const steps = (c.subtasks || []).map((s) => s.title).join(' ');
  const note = String(c.note || '').replace(/<[^>]*>/g, ' ');
  return `${c.title} ${note} ${c.ref || ''} ${c.url || ''} ${names} ${steps}`.toLowerCase().includes(t);
};
