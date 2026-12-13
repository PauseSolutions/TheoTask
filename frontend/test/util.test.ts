// Tests für die reine Logik im Frontend (keine Oberfläche, kein Browser)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { card, person, step } from './factory.ts';
import { today, addDays, diff, endOfWeek, isHidden, cardMatches, taskPeople, stepInfo, annKey, meetingOfWeek } from '../src/util.ts';

describe('Datum', () => {
  test('addDays und diff rechnen mit Tagen', () => {
    assert.equal(diff(addDays(today(), 5)), 5);
    assert.equal(diff(addDays(today(), -2)), -2);
    assert.equal(diff(today()), 0);
  });
  test('endOfWeek ist ein Sonntag und liegt höchstens 6 Tage voraus', () => {
    const e = endOfWeek();
    assert.equal(new Date(`${e}T12:00:00`).getDay(), 0);
    assert.ok(diff(e) >= 0 && diff(e) <= 6);
  });
  test('Zusammenkunftstag liegt in der laufenden Woche (Montag bis Sonntag)', () => {
    for (let day = 0; day <= 6; day++) {
      const d = meetingOfWeek(day);
      assert.equal(new Date(`${d}T12:00:00`).getDay(), day);
      assert.ok(diff(d) >= -6 && diff(d) <= 6);
    }
  });
  test('Bekanntmachung ohne Datum sortiert ans Ende', () => assert.ok(annKey({ announce_date: null }) > annKey({ announce_date: '2099-01-01' })));
});

describe('Vertraulich verbergen', () => {
  const secret = card({ kind: 'task', confidential: true, title: 'Geheim' });
  test('Nur vertrauliche Aufgaben werden bei eingeschaltetem Modus verborgen', () => {
    assert.equal(isHidden(secret, true), true);
    assert.equal(isHidden(secret, false), false);
    assert.equal(isHidden(card({ kind: 'task', confidential: false }), true), false);
    assert.equal(isHidden(card({ kind: 'info', confidential: true }), true), false);
  });
  test('Die Suche findet verborgene Aufgaben nicht', () => {
    assert.equal(cardMatches(secret, 'geheim', [], true), false);
    assert.equal(cardMatches(secret, 'geheim', [], false), true);
  });
});

describe('Suche', () => {
  const people = [person({ id: 1, name: 'Felix' })];
  const c = card({ kind: 'task', title: 'Reinigungsplan', note: '<p>mit <b>Marco</b></p>', person_ids: [1], subtasks: [] });
  test('findet Titel, Notiz ohne HTML-Marken und Namen der Beteiligten', () => {
    assert.equal(cardMatches(c, 'reinig', people), true);
    assert.equal(cardMatches(c, 'marco', people), true);
    assert.equal(cardMatches(c, 'felix', people), true);
    assert.equal(cardMatches(c, '<b>', people), false);
    assert.equal(cardMatches(c, 'xyz', people), false);
    assert.equal(cardMatches(c, '  ', people), true);
  });
});

describe('Schritte', () => {
  test('Wer gerade dran ist: aktueller Schritt, sonst die Personen der Aufgabe', () => {
    const t = card({ person_ids: [9], subtasks: [step({ id: 1, done: true, person_ids: [1] }), step({ id: 2, done: false, person_ids: [2] }), step({ id: 3, done: false, person_ids: [3] })] });
    assert.deepEqual(taskPeople(t), [2]);
    assert.deepEqual(taskPeople(card({ person_ids: [9], subtasks: [] })), [9]);
    const s = stepInfo(t);
    assert.equal(s?.index, 1);
    assert.equal(s?.total, 3);
  });
});
