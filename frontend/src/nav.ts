// Seiten der App: Überschriften, Menü, welche Seite was anlegt
import { today, diff, annKey } from './util.ts';
import type { Card, CardKind, Person, Project } from '../../shared/types.ts';
import type { NewPreset, ViewKey } from './appTypes.ts';

// Überschrift und Unterzeile je Seite
export const HEADS: Record<ViewKey, [string, string]> = {
  heute: ['Heute', 'Das steht für dich an.'],
  aufgaben: ['Aufgaben', 'Wer macht was bis wann. Oben tippen, die Liste filtert sofort.'],
  ann: ['Bekanntmachungen', 'Was angesagt werden muss, und wann.'],
  agenda: ['Ältestenbesprechung', 'Punkte für die Agenda sammeln, abhaken, Aufgaben daraus machen.'],
  themen: ['Themen und Artikel', 'Artikel von wol.jw.org und jw.org, nach Thema sortiert.'],
  infos: ['Infos', 'Listen, Anweisungen, Zugänge und Notizen aus Projekten, die du oft brauchst.'],
  archiv: ['Archiv', 'Alles Erledigte an einem Ort. Ein Tipp holt eine Karte zurück.'],
  personen: ['Personen', 'Älteste, DAG und andere anlegen. Archivierte Personen verschwinden aus der Auswahl, bleiben aber auf alten Karten stehen.'],
  projekte: ['Projekte', 'Alles zu einem Vorhaben an einem Ort: Aufgaben, Notizen und Termine.'],
  projekt: ['Projekt', 'Alle Aufgaben, Notizen und Termine dieses Projekts.'],
  projekttermine: ['Termine', 'Alle Termine eines Projekts als Liste.'],
  kalender: ['Kalender', 'Projekte, Termine, Aufgaben und Bekanntmachungen im Monat.'],
  vorlage: ['Einstellungen', 'Wann ist Zusammenkunft, und wie der Text für die Rundmail gebaut wird.'],
  sicherung: ['Sicherung', 'Alle Daten und Anhänge sichern oder wiederherstellen, damit nichts verloren geht.'],
  konto: ['Konto', 'Passwort ändern und abmelden.'],
};

// [Schlüssel, Beschriftung, Symbol, Abschnittstitel davor, ohne Zähler]
export type NavEntry = [key: ViewKey, label: string, icon: string, sectionBefore?: string | null, noCount?: boolean];
export const NAV: NavEntry[] = [
  ['heute', 'Heute', 'home'], ['aufgaben', 'Aufgaben', 'tasks'], ['projekte', 'Projekte', 'briefcase'], ['kalender', 'Kalender', 'calendar', null, true],
  ['ann', 'Bekanntmachungen', 'megaphone'], ['agenda', 'Ältestenbesprechung', 'meeting'],
  ['themen', 'Themen und Artikel', 'book', 'Nachschlagen'], ['infos', 'Infos', 'folder'],
  ['archiv', 'Archiv', 'archive', 'Verwaltung'], ['personen', 'Personen', 'people'],
  ['vorlage', 'Einstellungen', 'gear', null, true], ['sicherung', 'Sicherung', 'shield', null, true],
];
export const TYPE_FOR_VIEW: Partial<Record<ViewKey, CardKind>> = { ann: 'ann', agenda: 'agenda', themen: 'article', infos: 'info', kalender: 'event' };
// Suche gibt es nur auf Seiten mit Karten, nicht in der Verwaltung
export const SEARCH_VIEWS: ViewKey[] = ['heute', 'aufgaben', 'projekte', 'projekt', 'projekttermine', 'kalender', 'ann', 'agenda', 'themen', 'infos', 'archiv'];

// Adresse: /#/aufgaben, oder mit Nummer: /#/projekt/7 (ein einzelnes Projekt)
export interface Route { view: ViewKey; param: number | null }
export function routeFromHash(): Route {
  const [k = '', p] = window.location.hash.replace(/^#\/?/, '').split('/');
  return k in HEADS ? { view: k as ViewKey, param: /^\d+$/.test(p || '') ? Number(p) : null } : { view: 'heute', param: null };
}

// Was „Neu erfassen“ auf der aktuellen Seite anlegt: im Kalender einen Termin, in einem Projekt eine Aufgabe dieses Projekts
export function newOfView(view: ViewKey, viewParam: number | null): { type: CardKind; preset: NewPreset | null } {
  return { type: view === 'projekttermine' ? 'event' : (TYPE_FOR_VIEW[view] || 'task'), preset: (view === 'projekt' || view === 'projekttermine' || view === 'kalender') && viewParam ? { project_id: viewParam } : null };
}

// Zahlen im Menü
export function navCounts(cards: Card[], people: Person[], projects: Project[]): Record<string, number> {
  const t = today();
  const act = cards.filter((c) => c.kind === 'task' && !c.archived);
  const dueNow = act.filter((c) => c.due_date && c.due_date <= t).length; // fällige und überfällige Aufgaben, wie auf Heute (Für mich + Nachfassen)
  const annOpen = cards.filter((c) => c.kind === 'ann' && !c.archived);
  const annSoon = annOpen.filter((c) => diff(annKey(c)) <= 3).length;
  return {
    heute: dueNow + annSoon, // dieselbe Zahl wie auf der Heute-Seite
    aufgaben: act.length,
    ann: annOpen.length,
    agenda: cards.filter((c) => c.kind === 'agenda' && !c.archived).length,
    themen: cards.filter((c) => c.kind === 'article').length,
    infos: cards.filter((c) => c.kind === 'info').length,
    archiv: cards.filter((c) => c.archived).length,
    personen: people.filter((p) => !p.archived).length,
    projekte: projects.filter((p) => !p.archived).length,
  };
}
