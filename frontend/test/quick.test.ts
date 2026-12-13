// Schnellerfassung: "Hirtenbesuch @Felix #Kreiskongress morgen" wird in Titel, Person, Projekt und Datum zerlegt
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { parseQuick } from '../src/quick.ts';
import { person, project } from './factory.ts';

const people = [person({ id: 1, name: 'Felix' }), person({ id: 2, name: 'Björn' }), person({ id: 3, name: 'Alt', archived: true })];
const projects = [project({ id: 7, name: 'Kreiskongress' }), project({ id: 8, name: 'Dienstkomitee' }), project({ id: 9, name: 'Altprojekt', archived: true })];

// Freitag, 11.12.2026
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-11T10:00:00')); });
afterEach(() => vi.useRealTimers());

describe('Personen und Projekte', () => {
  test('@Name erkennt Personen am Namensanfang, mehrere sind möglich, doppelte zählen einmal', () => {
    const r = parseQuick('Besuch @Fel @Björn @Fel', people, projects);
    expect(r.personIds).toEqual([1, 2]);
    expect(r.title).toBe('Besuch');
  });
  test('Unbekannte oder archivierte Personen bleiben im Titel stehen', () => {
    expect(parseQuick('Frage @Xaver', people, projects).title).toBe('Frage @Xaver');
    expect(parseQuick('Frage @Alt', people, projects).personIds).toEqual([]);
  });
  test('#Projekt erkennt das Projekt, archivierte nicht', () => {
    expect(parseQuick('Planung #Kreis', people, projects).projectId).toBe(7);
    expect(parseQuick('Planung #Dienst', people, projects).projectId).toBe(8);
    expect(parseQuick('Planung #Altproj', people, projects).projectId).toBeNull();
  });
});

describe('Datum', () => {
  const date = (t: string) => parseQuick(t, people, projects).date;
  test('heute, morgen, übermorgen', () => {
    expect(date('Anruf heute')).toBe('2026-12-11');
    expect(date('Anruf morgen')).toBe('2026-12-12');
    expect(date('Anruf übermorgen')).toBe('2026-12-13');
  });
  test('in n Tagen, Wochen, Monaten', () => {
    expect(date('Termin in 3 Tagen')).toBe('2026-12-14');
    expect(date('Termin in 2 Wochen')).toBe('2026-12-25');
    expect(date('Termin in 1 Monat')).toBe('2027-01-11');
  });
  test('nächste Woche ist der kommende Montag', () => expect(date('Bericht nächste Woche')).toBe('2026-12-14'));
  test('Wochentage zeigen auf den nächsten Tag dieses Namens, nie auf heute', () => {
    expect(date('Besuch am Montag')).toBe('2026-12-14');
    expect(date('Besuch Donnerstag')).toBe('2026-12-17');
    expect(date('Besuch am Freitag')).toBe('2026-12-18');
    expect(date('Besuch am Fr')).toBe('2026-12-18');
  });
  test('Datum mit Punkten: ohne Jahr nächstes Vorkommen, mit Jahr genau', () => {
    expect(date('Frist 24.12.')).toBe('2026-12-24');
    expect(date('Frist 5.12.')).toBe('2027-12-05');
    expect(date('Frist 3.1.27')).toBe('2027-01-03');
    expect(date('Frist 24.12.2028')).toBe('2028-12-24');
  });
  test('Ungültige Kalenderdaten werden nicht erkannt und bleiben im Titel', () => {
    const r = parseQuick('Frist 31.2.', people, projects);
    expect(r.date).toBeNull();
    expect(r.title).toContain('31.2.');
  });
  test('Füllwörter vor dem Datum verschwinden mit', () => expect(parseQuick('Abgabe bis morgen', people, projects).title).toBe('Abgabe'));
  // Es zählt genau ein Datum; ein zweites bleibt im Titel stehen (die Muster werden in fester Reihenfolge geprüft, „übermorgen“ vor „morgen“)
  test('Nur ein Datum zählt', () => expect(parseQuick('morgen oder übermorgen', people, projects)).toMatchObject({ date: '2026-12-13', title: 'morgen oder' }));
});

describe('Titel', () => {
  test('Alles zusammen: Titel bleibt sauber, Leerzeichen und Satzzeichen werden bereinigt', () => {
    const r = parseQuick('  Hirtenbesuch Fam. K.  @Felix  #Kreiskongress   morgen,  ', people, projects);
    expect(r).toMatchObject({ title: 'Hirtenbesuch Fam. K.', personIds: [1], projectId: 7, date: '2026-12-12', dateText: 'morgen' });
  });
  test('Leere Eingabe ergibt leeren Titel ohne Fehler', () => expect(parseQuick('', people, projects)).toMatchObject({ title: '', personIds: [], projectId: null, date: null }));
  test('Wörter, die nur wie ein Datum aussehen, werden nicht zerschnitten (Morgenstern)', () => expect(parseQuick('Morgenstern besuchen', people, projects)).toMatchObject({ title: 'Morgenstern besuchen', date: null }));
});
