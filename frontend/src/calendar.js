// Reine Kalender-Logik (ohne Oberfläche), damit sie sich testen lässt
import { today, addDays, isHidden, HIDDEN_TITLE } from './util.js';

export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MAX_SPAN = 120; // so viele Tage zeigt ein Termin höchstens (Schutz vor Ausreißern)

export const ymOf = (isoDate) => isoDate.slice(0, 7);
export const ymAdd = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const monthTitle = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1, 12).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
};
export const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };

// Alle Tage, die die Monatsansicht zeigt: volle Wochen von Montag bis Sonntag (4 bis 6 Zeilen)
export function monthGrid(ym) {
  const [y, m] = ym.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1, 12).getDay() + 6) % 7;
  const weeks = Math.ceil((lead + daysInMonth(ym)) / 7);
  const start = addDays(`${ym}-01`, -lead);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

// Erster und letzter Tag eines Termins (eintägig, wenn kein Ende gesetzt ist)
export function eventSpan(c) {
  const start = String(c.event_date || '').slice(0, 10);
  if (!start) return null;
  let end = String(c.event_end || '').slice(0, 10) || start;
  if (end < start) end = start;
  const last = addDays(start, MAX_SPAN - 1);
  return { start, end: end > last ? last : end };
}
export const eventDays = (c) => {
  const s = eventSpan(c);
  if (!s) return [];
  const out = [];
  for (let d = s.start; d <= s.end; d = addDays(d, 1)) out.push(d);
  return out;
};
// "Tag 2 von 3" für mehrtägige Termine
export const eventDayInfo = (c, isoDay) => {
  const days = eventDays(c);
  const i = days.indexOf(isoDay);
  return { index: i, total: days.length, first: i === 0, last: i === days.length - 1 };
};

// Zeitraum eines Projekts: Beginn bis Ende; ist nur eines von beiden gesetzt, steht das Projekt an diesem einen Tag
export function projectSpan(p) {
  const s = String(p.start_date || '').slice(0, 10);
  const e = String(p.end_date || '').slice(0, 10);
  if (!s && !e) return null;
  const start = s || e;
  let end = e || s;
  if (end < start) end = start;
  const last = addDays(start, 366 * 3);
  return { start, end: end > last ? last : end, hasStart: !!s, hasEnd: !!e };
}
export const spanDays = (span) => {
  const out = [];
  for (let d = span.start; d <= span.end; d = addDays(d, 1)) out.push(d);
  return out;
};

export const TYPE_ORDER = { project: 0, event: 1, ann: 2, task: 3 };

// Alles, was im Kalender steht: Termine (über alle ihre Tage), Bekanntmachungen (Ansage am) und Aufgaben (Wiedervorvorlage).
// types: welche Arten sichtbar sind. Vertrauliche Aufgaben zeigen im Verborgen-Modus keinen Titel.
export function calendarItems(cards, { types = { event: true, ann: true, task: true, project: true }, discreet = false, projects = [] } = {}) {
  const map = new Map();
  const add = (isoDay, item) => { if (!map.has(isoDay)) map.set(isoDay, []); map.get(isoDay).push(item); };
  for (const c of cards) {
    if (c.kind === 'event' && types.event) {
      for (const d of eventDays(c)) add(d, { key: `e${c.id}`, kind: 'event', c, title: c.title, hidden: false });
    } else if (c.kind === 'ann' && types.ann && !c.archived && c.announce_date) {
      add(String(c.announce_date).slice(0, 10), { key: `a${c.id}`, kind: 'ann', c, title: c.title, hidden: false });
    } else if (c.kind === 'task' && types.task && !c.archived && c.due_date) {
      const hidden = isHidden(c, discreet);
      add(String(c.due_date).slice(0, 10), { key: `t${c.id}`, kind: 'task', c, title: hidden ? HIDDEN_TITLE : c.title, hidden });
    }
  }
  if (types.project) {
    for (const p of projects) {
      const span = p.archived ? null : projectSpan(p);
      if (!span) continue;
      for (const d of spanDays(span)) add(d, { key: `p${p.id}`, kind: 'project', project: p, c: null, title: p.name, hidden: false, span });
    }
  }
  for (const list of map.values()) list.sort((a, b) => TYPE_ORDER[a.kind] - TYPE_ORDER[b.kind] || a.title.localeCompare(b.title, 'de'));
  return map;
}

export const KIND_LABEL = { project: 'Projekt', event: 'Termin', ann: 'Bekanntmachung', task: 'Aufgabe' };

// Termin so ändern, dass Beginn und Ende zusammenpassen (Ende nie vor dem Beginn)
export const clampEnd = (start, end) => (end && start && end < start ? start : end || null);

// Termine eines Projekts: kommende zuerst, danach vergangene
export function splitEvents(events, now = today()) {
  const key = (c) => eventSpan(c);
  const upcoming = events.filter((c) => key(c) && key(c).end >= now).sort((a, b) => key(a).start.localeCompare(key(b).start) || a.title.localeCompare(b.title, 'de'));
  const past = events.filter((c) => key(c) && key(c).end < now).sort((a, b) => key(b).start.localeCompare(key(a).start));
  return { upcoming, past };
}
