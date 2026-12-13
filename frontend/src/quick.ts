// Ein-Zeilen-Erfassung: "Hirtenbesuch Fam. K. @Björn @Sven #Dienstkomitee morgen"
// erkennt Personen (@), Projekt (#) und ein Datum und lässt den Rest als Titel stehen.
import { today, addDays, addMonths } from './util.ts';
import type { Person, Project } from '../../shared/types.ts';

const L = '\\p{L}';
const WEEKDAYS: Record<string, number> = { montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonntag: 0, mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6, so: 0 };
const LONG = ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag', 'sonntag'];

const word = (re: string, flags = 'giu') => new RegExp(`(?<![${L}\\d])(?:${re})(?![${L}\\d])`, flags);
const startsWith = (a: string, b: string) => a.toLowerCase().startsWith(b.toLowerCase());

function nextWeekday(wd: number, from = today()): string {
  const cur = new Date(from + 'T12:00:00').getDay();
  let add = (wd - cur + 7) % 7;
  if (add === 0) add = 7;
  return addDays(from, add);
}

export interface QuickResult { title: string; personIds: number[]; projectId: number | null; date: string | null; dateText: string }

export function parseQuick(input: string, people: Person[] = [], projects: Project[] = []): QuickResult {
  let text = ` ${input} `;
  const personIds: number[] = [];
  let projectId: number | null = null;
  let date: string | null = null;
  let dateText = '';

  text = text.replace(new RegExp(`@([${L}.\\-]+)`, 'gu'), (m: string, name: string) => {
    const p = people.find((x) => !x.archived && startsWith(x.name, name));
    if (!p) return m;
    if (!personIds.includes(p.id)) personIds.push(p.id);
    return ' ';
  });
  text = text.replace(new RegExp(`#([${L}\\d\\-]+)`, 'gu'), (m: string, name: string) => {
    const p = projects.find((x) => !x.archived && startsWith(x.name, name));
    if (!p) return m;
    projectId = p.id;
    return ' ';
  });

  const take = (re0: RegExp, fn: (m: RegExpExecArray) => string | null | undefined) => {
    if (date) return;
    // Füllwörter vor dem Datum ("am", "bis", "zum", "ab") verschwinden mit
    const re = new RegExp(`(?:(?<![${L}\\d])(?:am|bis|zum|ab)\\s+)?${re0.source}`, re0.flags);
    const m = re.exec(text);
    if (!m) return;
    const v = fn(m);
    if (!v) return;
    date = v;
    dateText = m[0].trim();
    text = text.replace(m[0], ' ');
  };

  take(/(?<![\p{L}\d])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?(?![\p{L}\d])/u, (m) => {
    const d = Number(m[1]); const mo = Number(m[2]);
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
    const now = new Date();
    let y = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : now.getFullYear();
    const real = (yy: number) => { const t = new Date(yy, mo - 1, d, 12); return t.getFullYear() === yy && t.getMonth() === mo - 1 && t.getDate() === d; };
    const build = (yy: number) => `${yy}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!real(y)) return null;
    let iso = build(y);
    if (!m[3] && iso < today()) { y += 1; if (!real(y)) return null; iso = build(y); }
    return iso;
  });
  take(word('übermorgen'), () => addDays(today(), 2));
  take(word('morgen'), () => addDays(today(), 1));
  take(word('heute'), () => today());
  take(word('nächste[rn]?\\s+woche'), () => nextWeekday(1));
  take(word('in\\s+(\\d{1,3})\\s+(tag|tagen|woche|wochen|monat|monaten)'), (m) => {
    const n = Number(m[1]); const u = (m[2] ?? '').toLowerCase();
    return u.startsWith('tag') ? addDays(today(), n) : u.startsWith('woche') ? addDays(today(), 7 * n) : addMonths(today(), n);
  });
  take(word(`(?:am|nächsten|nächster|nächste)\\s+(${LONG.join('|')}|mo|di|mi|do|fr|sa|so)`), (m) => nextWeekday(WEEKDAYS[(m[1] ?? '').toLowerCase()] ?? 1));
  take(word(`(${LONG.join('|')})`), (m) => nextWeekday(WEEKDAYS[(m[1] ?? '').toLowerCase()] ?? 1));

  const title = text.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim().replace(/[,;]+$/, '').trim();
  return { title, personIds, projectId, date, dateText };
}
