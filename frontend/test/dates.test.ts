// Datumsrechnung und Anzeige: mit festem „Heute“ (Freitag, 11.12.2026), damit die Ergebnisse immer gleich sind
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { today, addDays, addMonths, diff, rel, fmt, fmtShort, dayLabel, remaining, ago, prettyTitle, nextMeetings, daysUntilMonday, endOfWeek, meetingOfWeek, fileLabel, fmtSize, stamp, errMsg } from '../src/util.ts';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-11T10:00:00')); });
afterEach(() => vi.useRealTimers());

describe('Tage rechnen', () => {
  test('heute, addDays über Monats- und Jahresgrenzen', () => {
    expect(today()).toBe('2026-12-11');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
  test('addMonths: Monatsende bleibt Monatsende, Jahreswechsel', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2026-12-11', 12)).toBe('2027-12-11');
  });
  test('diff zählt Tage, auch rückwärts', () => {
    expect(diff('2026-12-11')).toBe(0);
    expect(diff('2026-12-25')).toBe(14);
    expect(diff('2026-12-01')).toBe(-10);
  });
  test('Zeitumstellung verschiebt keinen Tag (Ende Oktober 2026)', () => expect(diff(addDays('2026-10-20', 10))).toBe(diff('2026-10-30')));
});

describe('Wochen', () => {
  test('Montag in 3 Tagen, Sonntag der Woche in 2 Tagen', () => {
    expect(daysUntilMonday()).toBe(3);
    expect(endOfWeek()).toBe('2026-12-13');
  });
  test('Tag der Zusammenkunft in der Woche (Donnerstag = 4 ist der 10.12.)', () => {
    expect(meetingOfWeek(4)).toBe('2026-12-10');
    expect(meetingOfWeek(0)).toBe('2026-12-13');
    expect(meetingOfWeek(1)).toBe('2026-12-07');
  });
  test('Nächste Zusammenkünfte ab heute, heute zählt mit', () => {
    expect(nextMeetings(5, 3)).toEqual(['2026-12-11', '2026-12-18', '2026-12-25']);
    expect(nextMeetings(4, 2)).toEqual(['2026-12-17', '2026-12-24']);
  });
});

describe('Anzeige', () => {
  test('rel', () => {
    expect(rel(-3)).toBe('seit 3 T. überfällig');
    expect(rel(0)).toBe('heute');
    expect(rel(1)).toBe('morgen');
    expect(rel(5)).toBe('in 5 Tagen');
  });
  test('fmt, fmtShort, dayLabel', () => {
    expect(fmt('2026-12-24')).toMatch(/Do\.?,? 24\. Dez/);
    expect(fmt(null)).toBe('');
    expect(fmtShort('2026-12-24')).toMatch(/Do\.? 24\.12\./);
    expect(dayLabel(null)).toBe('keine');
    expect(dayLabel('2026-12-12')).toContain('morgen');
  });
  test('ago', () => {
    expect(ago('2026-12-11T08:00:00')).toBe('heute');
    expect(ago('2026-12-10T08:00:00')).toBe('gestern');
    expect(ago('2026-12-05T08:00:00')).toBe('vor 6 Tagen');
    expect(ago('2026-11-20T08:00:00')).toBe('vor 3 Wochen');
    expect(ago('2026-08-01T08:00:00')).toBe('vor 4 Monaten');
  });
  test('Dateigrößen und Anzahl der Anhänge', () => {
    expect(fmtSize(500)).toBe('500 B');
    expect(fmtSize(2048)).toBe('2 KB');
    expect(fmtSize(5 * 1048576)).toBe('5.0 MB');
    expect(fileLabel(1)).toBe('1 Anhang');
    expect(fileLabel(3)).toBe('3 Anhänge');
  });
  test('stamp zeigt Tag und Monat', () => expect(stamp('2026-12-05T10:00:00')).toMatch(/5\. Dez/));
  test('errMsg liest Fehler und beliebige Werte', () => {
    expect(errMsg(new Error('kaputt'))).toBe('kaputt');
    expect(errMsg('Text')).toBe('Text');
  });
});

describe('Restzeit eines Projekts', () => {
  test('ohne Ende nichts, vorbei, heute', () => {
    expect(remaining(null)).toBeNull();
    expect(remaining('2026-12-10')).toEqual({ text: 'seit 1 Tag abgelaufen', warn: true });
    expect(remaining('2026-12-01')).toEqual({ text: 'seit 10 Tagen abgelaufen', warn: true });
    expect(remaining('2026-12-11')).toEqual({ text: 'endet heute', warn: true });
  });
  test('Tage, Monate und Tage; Warnung bei bis zu 14 Tagen', () => {
    expect(remaining('2026-12-12')).toEqual({ text: 'noch 1 Tag', warn: true });
    expect(remaining('2026-12-25')).toEqual({ text: 'noch 14 Tage', warn: true });
    expect(remaining('2026-12-26')).toEqual({ text: 'noch 15 Tage', warn: false });
    expect(remaining('2027-01-11')).toEqual({ text: 'noch 1 Monat', warn: false });
    expect(remaining('2027-03-14')).toEqual({ text: 'noch 3 Monate und 3 Tage', warn: false });
  });
});

describe('Links als Titel', () => {
  test('Hostname und letzter Teil des Pfads', () => {
    expect(prettyTitle('https://wol.jw.org/de/wol/d/r10/lp-x/ermunternde-hirtenbesuche')).toBe('wol.jw.org · Ermunternde hirtenbesuche');
    expect(prettyTitle('https://www.jw.org/')).toBe('jw.org');
  });
  test('Kein Link: unverändert', () => {
    expect(prettyTitle('Ein ganz normaler Titel')).toBe('Ein ganz normaler Titel');
    expect(prettyTitle('http://')).toBe('http://');
  });
});
