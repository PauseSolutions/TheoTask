// Tests für die Kalender-Logik
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { card, project } from './factory.ts';
import { monthGrid, ymAdd, monthTitle, daysInMonth, eventSpan, eventDays, eventDayInfo, calendarItems, clampEnd, splitEvents, projectSpan, spanDays } from '../src/calendar.ts';

describe('Monatsraster', () => {
  test('Dezember 2026 beginnt an einem Dienstag: Raster startet am Montag davor', () => {
    const g = monthGrid('2026-12');
    assert.equal(g[0], '2026-11-30');
    assert.equal(g.length % 7, 0);
    assert.ok(g.includes('2026-12-01') && g.includes('2026-12-31'));
    assert.equal(g[g.length - 1], '2027-01-03');
  });
  test('Jede Woche hat sieben Tage, Montag zuerst, 4 bis 6 Zeilen', () => {
    for (const ym of ['2026-02', '2026-03', '2027-02', '2028-02', '2026-08', '2026-11']) {
      const g = monthGrid(ym);
      assert.equal(new Date(`${g[0]}T12:00:00`).getDay(), 1, `${ym} beginnt nicht am Montag`);
      assert.ok(g.length >= 28 && g.length <= 42, `${ym}: ${g.length} Tage`);
      assert.equal(new Set(g).size, g.length, 'doppelte Tage');
    }
  });
  test('Februar 2027 (28 Tage, Montag der 1.) passt in genau 4 Zeilen', () => assert.equal(monthGrid('2027-02').length, 28));
  test('Monate rechnen über Jahresgrenzen', () => {
    assert.equal(ymAdd('2026-12', 1), '2027-01');
    assert.equal(ymAdd('2026-01', -1), '2025-12');
    assert.equal(ymAdd('2026-03', -14), '2025-01');
    assert.equal(daysInMonth('2028-02'), 29);
    assert.match(monthTitle('2026-12'), /Dezember 2026/);
  });
});

describe('Termine über mehrere Tage', () => {
  const c = { event_date: '2026-12-10', event_end: '2026-12-12' };
  test('Spanne und Tage', () => {
    assert.deepEqual(eventSpan(c), { start: '2026-12-10', end: '2026-12-12' });
    assert.deepEqual(eventDays(c), ['2026-12-10', '2026-12-11', '2026-12-12']);
    assert.deepEqual(eventDays({ event_date: '2026-12-10', event_end: null }), ['2026-12-10']);
  });
  test('Ein Ende vor dem Beginn wird wie eintägig behandelt, nie als Endlosschleife', () => {
    assert.deepEqual(eventDays({ event_date: '2026-12-10', event_end: '2026-12-01' }), ['2026-12-10']);
    assert.equal(eventDays({ event_date: '2026-01-01', event_end: '2030-01-01' }).length, 120, 'gedeckelt');
    assert.equal(eventSpan({ event_date: null, event_end: null }), null);
  });
  test('Tag 2 von 3', () => {
    assert.deepEqual(eventDayInfo(c, '2026-12-11'), { index: 1, total: 3, first: false, last: false });
    assert.equal(eventDayInfo(c, '2026-12-10').first, true);
    assert.equal(eventDayInfo(c, '2026-12-12').last, true);
  });
  test('Ende nie vor dem Beginn', () => {
    assert.equal(clampEnd('2026-12-10', '2026-12-05'), '2026-12-10');
    assert.equal(clampEnd('2026-12-10', '2026-12-12'), '2026-12-12');
    assert.equal(clampEnd('2026-12-10', null), null);
  });
});

describe('Alles im Kalender', () => {
  const cards = [
    card({ id: 1, kind: 'event', title: 'Kongress', event_date: '2026-12-10', event_end: '2026-12-11' }),
    card({ id: 2, kind: 'task', title: 'Aufgabe A', due_date: '2026-12-10' }),
    card({ id: 3, kind: 'task', title: 'Erledigt', due_date: '2026-12-10', archived: true }),
    card({ id: 4, kind: 'ann', title: 'Ansage', announce_date: '2026-12-10' }),
    card({ id: 5, kind: 'ann', title: 'Ohne Datum', announce_date: null }),
    card({ id: 6, kind: 'task', title: 'Geheim', due_date: '2026-12-11', confidential: true }),
    card({ id: 7, kind: 'info', title: 'Info', due_date: '2026-12-10' }),
    card({ id: 8, kind: 'agenda', title: 'Punkt' }),
  ];
  test('Termine über alle Tage, Aufgaben und Bekanntmachungen am Datum, Erledigtes und Fremdes nicht', () => {
    const m = calendarItems(cards);
    assert.deepEqual(m.get('2026-12-10')?.map((i) => i.c?.id), [1, 4, 2], 'Reihenfolge: Termin, Ansage, Aufgabe');
    assert.deepEqual(m.get('2026-12-11')?.map((i) => i.c?.id), [1, 6]);
    assert.equal(m.size, 2);
  });
  test('Arten lassen sich ausblenden', () => {
    const m = calendarItems(cards, { types: { event: false, ann: true, task: false } });
    assert.deepEqual([...m.keys()], ['2026-12-10']);
    assert.deepEqual(m.get('2026-12-10')?.map((i) => i.c?.id), [4]);
  });
  test('Vertrauliche Aufgaben zeigen im Verborgen-Modus keinen Titel', () => {
    assert.equal(calendarItems(cards, { discreet: true }).get('2026-12-11')?.find((i) => i.c?.id === 6)?.title, 'Vertraulich');
    assert.equal(calendarItems(cards, { discreet: false }).get('2026-12-11')?.find((i) => i.c?.id === 6)?.title, 'Geheim');
  });
});

describe('Termine eines Projekts', () => {
  test('Kommende zuerst (nach Beginn), vergangene danach (neueste zuerst)', () => {
    const ev = [
      card({ id: 1, kind: 'event', title: 'Alt', event_date: '2026-11-01' }),
      card({ id: 2, kind: 'event', title: 'Später', event_date: '2026-12-20' }),
      card({ id: 3, kind: 'event', title: 'Läuft noch', event_date: '2026-12-08', event_end: '2026-12-12' }),
      card({ id: 4, kind: 'event', title: 'Älter', event_date: '2026-10-01' }),
    ];
    const r = splitEvents(ev, '2026-12-10');
    assert.deepEqual(r.upcoming.map((c) => c.id), [3, 2]);
    assert.deepEqual(r.past.map((c) => c.id), [1, 4]);
  });
});

describe('Projekte im Kalender', () => {
  test('Zeitraum: Beginn bis Ende; nur eines von beiden steht an diesem einen Tag; ohne Datum nichts', () => {
    assert.deepEqual(projectSpan({ start_date: '2026-12-10', end_date: '2026-12-12' }), { start: '2026-12-10', end: '2026-12-12', hasStart: true, hasEnd: true });
    assert.deepEqual(spanDays(projectSpan({ start_date: '2026-12-10', end_date: '2026-12-12' })!), ['2026-12-10', '2026-12-11', '2026-12-12']);
    assert.deepEqual(projectSpan({ start_date: null, end_date: '2026-12-12' }), { start: '2026-12-12', end: '2026-12-12', hasStart: false, hasEnd: true });
    assert.equal(projectSpan({ start_date: null, end_date: null }), null);
    assert.equal(projectSpan({ start_date: '2026-12-10', end_date: '2026-12-01' })?.end, '2026-12-10');
  });
  test('Projekte stehen an jedem Tag ihres Zeitraums, archivierte nicht, abschaltbar', () => {
    const projects = [project({ id: 1, name: 'Kongress', start_date: '2026-12-10', end_date: '2026-12-11' }), project({ id: 2, name: 'Alt', start_date: '2026-12-10', end_date: null, archived: true }), project({ id: 3, name: 'Ohne' })];
    const m = calendarItems([], { types: { project: true }, projects });
    assert.deepEqual([...m.keys()].sort(), ['2026-12-10', '2026-12-11']);
    assert.equal(m.get('2026-12-10')?.length, 1);
    assert.equal(m.get('2026-12-10')?.[0]?.kind, 'project');
    assert.equal(calendarItems([], { types: { project: false }, projects }).size, 0);
  });
});
