// Gemeinsame Prüfungen für Eingaben (API und Backup-Import)
import type { CardKind, TaskStatus } from '../../shared/types.ts';

// Eine Prüfung gibt den bereinigten Wert zurück oder undefined, wenn der Wert ungültig ist
export type Check<T> = (v: unknown) => T | undefined;

export const isId = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0 && v < 2 ** 31;
// Echtes Kalenderdatum: 2026-02-31 ist ungültig (die Datenbank würde es sonst mit einem Serverfehler ablehnen)
export const isDate = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y = 0, m = 0, d = 0] = v.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && y <= 2200 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
export const text = (max: number): Check<string> => (v) => (typeof v === 'string' && v.length <= max ? v : undefined);
export const oneOf = <T extends string>(...opts: readonly T[]): Check<T> => (v) => (opts.includes(v as T) ? (v as T) : undefined);
export const nullable = <T>(fn: Check<T>): Check<T | null> => (v) => (v === null ? null : fn(v));
export const date: Check<string> = (v) => (isDate(v) ? v : undefined);
export const bool: Check<boolean> = (v) => (typeof v === 'boolean' ? v : undefined);
export const id: Check<number> = (v) => (isId(v) ? v : undefined);

export const CARD_FIELDS = {
  title: ((v) => (typeof v === 'string' && v.trim() && v.length <= 500 ? v.trim() : undefined)) as Check<string>,
  note: text(200000),
  status: oneOf<TaskStatus>('offen', 'gefragt', 'erledigt'), // Offen, Nachgefragt, Done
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
export type CardField = keyof typeof CARD_FIELDS;
// Die geprüften Felder einer Karte, wie pickFields sie liefert (nur die, die gesendet wurden)
export type CardInput = { [K in CardField]?: Exclude<ReturnType<(typeof CARD_FIELDS)[K]>, undefined> };
export const KINDS: readonly CardKind[] = ['task', 'ann', 'agenda', 'article', 'info', 'event'];
// Ein Termin braucht einen Beginn, und das Ende liegt nicht davor
export const eventError = (start: string | null | undefined, end: string | null | undefined): string | null => (!start ? 'Ein Termin braucht ein Datum.' : end && end < start ? 'Das Ende liegt vor dem Beginn.' : null);
export const RUBRIC_ICONS = ['list', 'book', 'key', 'shield', 'wallet', 'folder', 'mail', 'people', 'briefcase', 'tag', 'lock', 'calendar', 'megaphone', 'file', 'image', 'link'];
export const ROLES = ['Ältester', 'DAG', 'Verkündiger'] as const;
