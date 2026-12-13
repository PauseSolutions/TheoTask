// Navigation: Menüzahlen, was „Neu erfassen“ anlegt, Seite aus der Adresse
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { navCounts, newOfView, routeFromHash, HEADS, NAV, SEARCH_VIEWS, TYPE_FOR_VIEW } from '../src/nav.ts';
import { card, person, project } from './factory.ts';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-11T10:00:00')); });
afterEach(() => vi.useRealTimers());

describe('Menüzahlen', () => {
  const cards = [
    card({ id: 1, kind: 'task', due_date: '2026-12-10' }), // überfällig: zählt für Heute
    card({ id: 2, kind: 'task', due_date: '2026-12-11' }), // heute
    card({ id: 3, kind: 'task', due_date: '2026-12-20' }), // später
    card({ id: 4, kind: 'task', archived: true }),
    card({ id: 5, kind: 'ann', announce_date: '2026-12-13' }), // in 2 Tagen: zählt für Heute
    card({ id: 6, kind: 'ann', announce_date: '2027-01-30' }),
    card({ id: 7, kind: 'agenda' }), card({ id: 8, kind: 'article' }), card({ id: 9, kind: 'info' }),
    card({ id: 10, kind: 'ann', archived: true }),
  ];
  const c = navCounts(cards, [person({ id: 1 }), person({ id: 2, archived: true })], [project({ id: 1 }), project({ id: 2, archived: true })]);
  test('Heute zählt fällige Aufgaben und bald fällige Ansagen', () => expect(c.heute).toBe(3));
  test('Aufgaben sind alle offenen, Ansagen die offenen', () => { expect(c.aufgaben).toBe(3); expect(c.ann).toBe(2); });
  test('Agenda, Artikel, Infos, Archiv', () => { expect(c.agenda).toBe(1); expect(c.themen).toBe(1); expect(c.infos).toBe(1); expect(c.archiv).toBe(2); });
  test('Archivierte Personen und Projekte zählen nicht', () => { expect(c.personen).toBe(1); expect(c.projekte).toBe(1); });
});

describe('Neu erfassen', () => {
  test('Standard ist eine Aufgabe, jede Seite hat ihre Art', () => {
    expect(newOfView('aufgaben', null)).toEqual({ type: 'task', preset: null });
    expect(newOfView('ann', null).type).toBe('ann');
    expect(newOfView('agenda', null).type).toBe('agenda');
    expect(newOfView('themen', null).type).toBe('article');
    expect(newOfView('infos', null).type).toBe('info');
    expect(newOfView('kalender', null).type).toBe('event');
  });
  test('Auf einer Projektseite gehört das Neue gleich zum Projekt', () => {
    expect(newOfView('projekt', 7)).toEqual({ type: 'task', preset: { project_id: 7 } });
    expect(newOfView('projekttermine', 7)).toEqual({ type: 'event', preset: { project_id: 7 } });
    expect(newOfView('kalender', 7)).toEqual({ type: 'event', preset: { project_id: 7 } });
  });
});

describe('Seite aus der Adresse', () => {
  test('Bekannte Seite, mit und ohne Nummer', () => {
    window.location.hash = '#/aufgaben';
    expect(routeFromHash()).toEqual({ view: 'aufgaben', param: null });
    window.location.hash = '#/projekt/12';
    expect(routeFromHash()).toEqual({ view: 'projekt', param: 12 });
    window.location.hash = '#/kalender/3';
    expect(routeFromHash()).toEqual({ view: 'kalender', param: 3 });
  });
  test('Unbekannte Seite, leere Adresse oder keine Zahl ergeben Heute bzw. keine Nummer', () => {
    window.location.hash = '#/gibtsnicht';
    expect(routeFromHash()).toEqual({ view: 'heute', param: null });
    window.location.hash = '';
    expect(routeFromHash()).toEqual({ view: 'heute', param: null });
    window.location.hash = '#/projekt/abc';
    expect(routeFromHash()).toEqual({ view: 'projekt', param: null });
  });
});

describe('Aufbau der Seitenliste', () => {
  test('Jeder Menüpunkt hat eine Überschrift', () => { for (const [k] of NAV) expect(HEADS[k]).toBeTruthy(); });
  test('Reihenfolge oben: Heute, Aufgaben, Projekte, Kalender', () => expect(NAV.slice(0, 4).map((n) => n[0])).toEqual(['heute', 'aufgaben', 'projekte', 'kalender']));
  test('Suche gibt es nicht in der Verwaltung', () => { for (const k of ['personen', 'vorlage', 'sicherung', 'konto'] as const) expect(SEARCH_VIEWS).not.toContain(k); });
  test('Alle Arten, die eine Seite anlegt, sind echte Kartenarten', () => { for (const t of Object.values(TYPE_FOR_VIEW)) expect(['task', 'ann', 'agenda', 'article', 'info', 'event']).toContain(t); });
});
