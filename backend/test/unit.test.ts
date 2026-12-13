// Schnelle Tests ohne Datenbank und Server
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, MIN_PASSWORD, parseCookies } from '../src/auth.ts';
import { CARD_FIELDS, isDate, isId, KINDS, ROLES, eventError } from '../src/validate.ts';

describe('Passwörter', () => {
  test('Hash ist gesalzen und prüft richtig', async () => {
    const a = await hashPassword('ein-gutes-passwort');
    const b = await hashPassword('ein-gutes-passwort');
    assert.notEqual(a, b, 'zwei Hashes desselben Passworts dürfen nicht gleich sein');
    assert.match(a, /^scrypt\$/);
    assert.equal(await verifyPassword('ein-gutes-passwort', a), true);
    assert.equal(await verifyPassword('ein-falsches-passwort', a), false);
  });
  test('Unbekannter Benutzer (kein Hash) lässt sich nie anmelden', async () => {
    assert.equal(await verifyPassword('irgendwas', undefined), false);
  });
  test('Mindestlänge ist 12', () => assert.equal(MIN_PASSWORD, 12));
});

describe('Cookies', () => {
  test('parseCookies liest mehrere Werte', () => {
    assert.deepEqual({ ...parseCookies('a=1; theotask_session=xyz; b=2') }, { a: '1', theotask_session: 'xyz', b: '2' });
  });
});

describe('Eingabeprüfung', () => {
  test('Datum und Ids', () => {
    assert.equal(isDate('2026-12-10'), true);
    assert.equal(isDate('10.12.2026'), false);
    assert.equal(isDate('2026-13-45'), false);
    assert.equal(isDate('2026-02-31'), false, 'den 31. Februar gibt es nicht');
    assert.equal(isDate('2026-04-31'), false);
    assert.equal(isDate('2024-02-29'), true, 'Schaltjahr');
    assert.equal(isDate('2026-02-29'), false);
    assert.equal(isDate('0001-01-01'), false);
    assert.equal(isId(5), true);
    assert.equal(isId(0), false);
    assert.equal(isId('5'), false);
  });
  test('Titel: nötig, getrimmt, höchstens 500 Zeichen', () => {
    assert.equal(CARD_FIELDS.title('  Hallo  '), 'Hallo');
    assert.equal(CARD_FIELDS.title('   '), undefined);
    assert.equal(CARD_FIELDS.title('x'.repeat(501)), undefined);
  });
  test('Stand nur Offen, Nachgefragt, Erledigt', () => {
    assert.equal(CARD_FIELDS.status('offen'), 'offen');
    assert.equal(CARD_FIELDS.status('gefragt'), 'gefragt');
    assert.equal(CARD_FIELDS.status('zugesagt'), undefined);
  });
  test('Vertraulich ist ein Wahrheitswert', () => {
    assert.equal(CARD_FIELDS.confidential(true), true);
    assert.equal(CARD_FIELDS.confidential('ja'), undefined);
  });
  test('Termin: Beginn nötig, Ende nicht davor', () => {
    assert.equal(eventError('2026-12-10', null), null);
    assert.equal(eventError('2026-12-10', '2026-12-10'), null, 'eintägig mit gleichem Ende');
    assert.equal(eventError('2026-12-10', '2026-12-12'), null);
    assert.match(String(eventError(null, null)), /Datum/);
    assert.match(String(eventError('2026-12-10', '2026-12-09')), /vor dem Beginn/);
  });
  test('Arten und Rollen', () => {
    assert.deepEqual(KINDS, ['task', 'ann', 'agenda', 'article', 'info', 'event']);
    assert.deepEqual(ROLES, ['Ältester', 'DAG', 'Verkündiger']);
  });
});
