// Reine Kalender-Logik (ohne Oberfläche), damit sie sich testen lässt
import type { Card, IsoDate, Project } from '../../shared/types.ts';
import { today, addDays, isHidden, HIDDEN_TITLE } from './util.ts';

export const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MAX_SPAN = 120; // so viele Tage zeigt ein Termin höchstens (Schutz vor Ausreißern)

export const ymOf = (isoDate: string): string => isoDate.slice(0, 7);
// Jahr und Monat aus 'JJJJ-MM'
const ymParts = (ym: string): [number, number] => { const [y = 0, m = 1] = ym.split('-').map(Number); return [y, m]; };

export const ymAdd = (ym: string, n: number): string => {
  const [y, m] = ymParts(ym);
  const d = new Date(y, m - 1 + n, 1, 12);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const monthTitle = (ym: string): string => {
  const [y, m] = ymParts(ym);
  return new Date(y, m - 1, 1, 12).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
};
export const daysInMonth = (ym: string): number => { const [y, m] = ymParts(ym); return new Date(y, m, 0).getDate(); };

// Alle Tage, die die Monatsansicht zeigt: volle Wochen von Montag bis Sonntag (4 bis 6 Zeilen)
export function monthGrid(ym: string): IsoDate[] {
  const [y, m] = ymParts(ym);
  const lead = (new Date(y, m - 1, 1, 12).getDay() + 6) % 7;
  const weeks = Math.ceil((lead + daysInMonth(ym)) / 7);
  const start = addDays(`${ym}-01`, -lead);
  return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
}

// Erster und letzter Tag eines Termins (eintägig, wenn kein Ende gesetzt ist)
export function eventSpan(c: Pick<Card, 'event_date' | 'event_end'>): { start: IsoDate; end: IsoDate } | null {
  const start = String(c.event_date || '').slice(0, 10);
  if (!start) return null;
  let end = String(c.event_end || '').slice(0, 10) || start;
  if (end < start) end = start;
  const last = addDays(start, MAX_SPAN - 1);
  return { start, end: end > last ? last : end };
}
export const eventDays = (c: Pick<Card, 'event_date' | 'event_end'>): IsoDate[] => {
  const s = eventSpan(c);
  if (!s) return [];
  const out: IsoDate[] = [];
  for (let d = s.start; d <= s.end; d = addDays(d, 1)) out.push(d);
  return out;
};
// "Tag 2 von 3" für mehrtägige Termine
export const eventDayInfo = (c: Pick<Card, 'event_date' | 'event_end'>, isoDay: string) => {
  const days = eventDays(c);
  const i = days.indexOf(isoDay);
  return { index: i, total: days.length, first: i === 0, last: i === days.length - 1 };
};

// Zeitraum eines Projekts: Beginn bis Ende; ist nur eines von beiden gesetzt, steht das Projekt an diesem einen Tag
export interface ProjectSpan { start: IsoDate; end: IsoDate; hasStart: boolean; hasEnd: boolean }
export function projectSpan(p: Pick<Project, 'start_date' | 'end_date'>): ProjectSpan | null {
  const s = String(p.start_date || '').slice(0, 10);
  const e = String(p.end_date || '').slice(0, 10);
  if (!s && !e) return null;
  const start = s || e;
  let end = e || s;
  if (end < start) end = start;
  const last = addDays(start, 366 * 3);
  return { start, end: end > last ? last : end, hasStart: !!s, hasEnd: !!e };
}
export const spanDays = (span: { start: IsoDate; end: IsoDate }): IsoDate[] => {
  const out: IsoDate[] = [];
  for (let d = span.start; d <= span.end; d = addDays(d, 1)) out.push(d);
  return out;
};

export const TYPE_ORDER: Record<string, number> = { project: 0, event: 1, ann: 2, task: 3 };

// Alles, was im Kalender steht: Termine (über alle ihre Tage), Bekanntmachungen (Ansage am) und Aufgaben (Wiedervorvorlage).
// types: welche Arten sichtbar sind. Vertrauliche Aufgaben zeigen im Verborgen-Modus keinen Titel.
export type CalendarTypes = Record<'project' | 'event' | 'ann' | 'task', boolean>;
export type CalendarItem =
  | { key: string; kind: 'project'; project: Project; c: null; title: string; hidden: false; span: ProjectSpan }
  | { key: string; kind: 'event' | 'ann' | 'task'; c: Card; title: string; hidden: boolean };

export function calendarItems(
  cards: Card[],
  { types = { event: true, ann: true, task: true, project: true }, discreet = false, projects = [] }: { types?: Partial<CalendarTypes>; discreet?: boolean; projects?: Project[] } = {},
): Map<IsoDate, CalendarItem[]> {
  const map = new Map<IsoDate, CalendarItem[]>();
  const add = (isoDay: IsoDate, item: CalendarItem) => { const list = map.get(isoDay); if (list) list.push(item); else map.set(isoDay, [item]); };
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
  for (const list of map.values()) list.sort((a, b) => (TYPE_ORDER[a.kind] ?? 9) - (TYPE_ORDER[b.kind] ?? 9) || a.title.localeCompare(b.title, 'de'));
  return map;
}

export const KIND_LABEL: Record<CalendarItem['kind'], string> = { project: 'Projekt', event: 'Termin', ann: 'Bekanntmachung', task: 'Aufgabe' };

// Termin so ändern, dass Beginn und Ende zusammenpassen (Ende nie vor dem Beginn)
export const clampEnd = (start: string | null, end: string | null): string | null => (end && start && end < start ? start : end || null);

// Termine eines Projekts: kommende zuerst, danach vergangene
export function splitEvents(events: Card[], now: string = today()): { upcoming: Card[]; past: Card[] } {
  const start = (c: Card) => eventSpan(c)?.start ?? '';
  const end = (c: Card) => eventSpan(c)?.end ?? '';
  const valid = events.filter((c) => eventSpan(c));
  const upcoming = valid.filter((c) => end(c) >= now).sort((a, b) => start(a).localeCompare(start(b)) || a.title.localeCompare(b.title, 'de'));
  const past = valid.filter((c) => end(c) < now).sort((a, b) => start(b).localeCompare(start(a)));
  return { upcoming, past };
}
