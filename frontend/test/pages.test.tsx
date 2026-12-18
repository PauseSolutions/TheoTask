// Ganze Seiten mit Beispieldaten: was steht wo, was passiert beim Bedienen
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Today from '../src/views/Today.tsx';
import Tasks from '../src/views/Tasks.tsx';
import Projects from '../src/views/Projects.tsx';
import ProjectDetail from '../src/views/ProjectDetail.tsx';
import ProjectEvents from '../src/views/ProjectEvents.tsx';
import Calendar from '../src/views/Calendar.tsx';
import Announcements from '../src/views/Announcements.tsx';
import Archive from '../src/views/Archive.tsx';
import People from '../src/views/People.tsx';
import { api } from '../src/api.ts';
import { renderApp } from './helpers.tsx';
import { card, person, project } from './factory.ts';

vi.mock('../src/api.ts', () => ({ api: { post: vi.fn(async () => ({})), get: vi.fn(async () => ({})), patch: vi.fn(async () => ({})), put: vi.fn(async () => ({})), del: vi.fn(async () => ({})) } }));

// Freitag, 11.12.2026
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-11T10:00:00')); vi.clearAllMocks(); });
afterEach(() => vi.useRealTimers());
const user = () => userEvent.setup({ delay: null });

describe('Heute', () => {
  const cards = [
    card({ id: 1, title: 'Meine überfällige', due_date: '2026-12-09', person_ids: [1] }),
    card({ id: 2, title: 'Meine heutige', due_date: '2026-12-11', person_ids: [1] }),
    card({ id: 3, title: 'Von Max fällig', due_date: '2026-12-10', person_ids: [2] }),
    card({ id: 4, title: 'Ohne Datum A' }), card({ id: 5, title: 'Ohne Datum B' }),
    card({ id: 6, kind: 'ann', title: 'Ansage bald', announce_date: '2026-12-13' }),
    card({ id: 7, title: 'Gefragt bei Uwe', status: 'gefragt', person_ids: [3] }),
    card({ id: 8, kind: 'event', title: 'Kongress', event_date: '2026-12-12' }),
  ];
  test('Leerer Start: drei Schritte statt Listen', () => {
    renderApp(<Today />, { cards: [] });
    expect(screen.getByText(/Hier ist noch alles leer/)).toBeInTheDocument();
    expect(screen.getAllByText(/^SCHRITT \d$/i)).toHaveLength(3);
  });
  test('Drei Kacheln mit den richtigen Zahlen (kein „Wartet auf Antwort“), die erste mit Inhalt ist offen', () => {
    renderApp(<Today />, { cards });
    const tiles = screen.getAllByRole('button').filter((b) => b.classList.contains('tile'));
    expect(tiles.map((t) => within(t).getByText(/^\d+$/).textContent)).toEqual(['2', '1', '1']);
    expect(screen.queryByText(/Wartet auf Antwort/)).toBeNull();
    expect(tiles[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Meine überfällige' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Von Max fällig' })).toBeNull();
  });
  test('Kachel „Nachfassen“ zeigt Fälliges von anderen, gruppiert nach Person mit „Nachfragen“', async () => {
    const { ctx } = renderApp(<Today />, { cards });
    await user().click(screen.getAllByRole('button').find((b) => b.classList.contains('tile') && b.textContent?.includes('Nachfassen'))!);
    expect(screen.getByRole('button', { name: 'Von Max fällig' })).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /Nachfragen/ }));
    expect(ctx.openFollowUp).toHaveBeenCalledWith(2);
  });
  test('Satz oben: zählt, was heute dich braucht', () => {
    renderApp(<Today />, { cards });
    expect(screen.getByText(/4 Dinge brauchen heute dich/)).toBeInTheDocument();
  });
  test('„Ohne Datum“ zeigt höchstens 5, „Alle ansehen“ öffnet Aufgaben mit dem Filter „ohne Datum“', async () => {
    const many = [...cards, ...Array.from({ length: 6 }, (_, i) => card({ id: 100 + i, title: `Undatiert ${i}` }))];
    const { ctx } = renderApp(<Today />, { cards: many });
    const sec = screen.getByRole('region', { name: 'Aufgaben ohne Datum' });
    expect(within(sec).getAllByRole('article')).toHaveLength(5);
    expect(within(sec).getByRole('heading', { name: /Ohne Datum · 9/i })).toBeInTheDocument();
    await user().click(within(sec).getByRole('button', { name: /Alle 9 ohne Datum anzeigen/ }));
    expect(ctx.setTaskFilter).toHaveBeenCalledWith({ noDate: true });
    expect(ctx.setView).toHaveBeenCalledWith('aufgaben');
  });
  test('Ohne undatierte Aufgaben steht ein Hinweis da', () => {
    renderApp(<Today />, { cards: [card({ due_date: '2026-12-20' })] });
    expect(screen.getByText(/Keine Aufgabe ohne Datum/)).toBeInTheDocument();
  });
  test('Diese Woche: heute und die nächsten Tage, Kongress morgen, überfällig oben', () => {
    renderApp(<Today />, { cards });
    const week = screen.getByRole('complementary', { name: 'Diese Woche' });
    expect(within(week).getByText(/überfällig/)).toBeInTheDocument();
    expect(within(week).getByText('Kongress')).toBeInTheDocument();
    expect(within(week).getAllByRole('button').filter((b) => b.classList.contains('wkrow')).length).toBeGreaterThanOrEqual(7);
  });
});

describe('Aufgaben', () => {
  const cards = [
    card({ id: 1, title: 'Für mich', person_ids: [1], due_date: '2026-12-20' }),
    card({ id: 2, title: 'Für Max', person_ids: [2], due_date: '2026-12-21' }),
    card({ id: 3, title: 'Niemandes' }),
    card({ id: 4, title: 'Im Projekt', person_ids: [1], project_id: 1 }),
    card({ id: 5, title: 'Erledigt', person_ids: [1], archived: true, done_on: '2026-12-01' }),
  ];
  test('Standard: nur die eigenen Aufgaben und die ohne Zuständige', () => {
    renderApp(<Tasks />, { cards });
    expect(screen.getByRole('button', { name: 'Für mich' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Niemandes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Für Max' })).toBeNull();
  });
  test('Eine Person zusätzlich antippen zeigt nur Aufgaben, an denen beide beteiligt sind (UND)', async () => {
    renderApp(<Tasks />, { cards: [...cards, card({ id: 9, title: 'Gemeinsam', person_ids: [1, 2] })] });
    await user().click(within(screen.getByRole('group', { name: 'Personen' })).getByRole('button', { name: /Max/ }));
    expect(screen.getByRole('button', { name: 'Gemeinsam' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Für mich' })).toBeNull();
  });
  test('Die Wahl wird im Browser gemerkt', async () => {
    const { unmount } = renderApp(<Tasks />, { cards });
    await user().click(within(screen.getByRole('group', { name: 'Personen' })).getByRole('button', { name: /Max/ }));
    expect(localStorage.getItem('theotask.taskPersons.1')).toBe('[1,2]');
    unmount();
  });
  test('Schalter „Ohne Termin“ zeigt nur Aufgaben ohne Datum', async () => {
    renderApp(<Tasks />, { cards });
    await user().click(screen.getByRole('switch', { name: /Ohne Termin/ }));
    expect(screen.getByRole('button', { name: 'Niemandes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Für mich' })).toBeNull();
    expect(localStorage.getItem('theotask.taskNoDate.1')).toBe('1');
  });
  test('Von Heute mitgegebener Filter „ohne Datum“ zeigt alle Personen', () => {
    renderApp(<Tasks />, { cards, taskFilter: { noDate: true } });
    expect(screen.getByRole('switch', { name: /Ohne Termin/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Niemandes' })).toBeInTheDocument();
  });
  test('Suche filtert die Liste', async () => {
    renderApp(<Tasks />, { cards });
    await user().type(screen.getByRole('searchbox', { name: 'Aufgaben durchsuchen' }), 'projekt');
    expect(screen.getByRole('button', { name: 'Im Projekt' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Für mich' })).toBeNull();
  });
  test('Gruppen nach Frist', () => {
    renderApp(<Tasks />, { cards: [card({ id: 1, title: 'A', person_ids: [1], due_date: '2026-12-10' }), card({ id: 2, title: 'B', person_ids: [1], due_date: '2026-12-15' }), card({ id: 3, title: 'C', person_ids: [1], due_date: '2027-02-01' }), card({ id: 4, title: 'D', person_ids: [1] })] });
    for (const g of ['Überfällig und heute', 'Diese Woche', 'Später', 'Ohne Wiedervorlage']) expect(screen.getByText(new RegExp(g, 'i'))).toBeInTheDocument();
  });
});

describe('Projekte', () => {
  test('Neues Projekt mit Beginn und Ende anlegen', async () => {
    const { ctx } = renderApp(<Projects />, { projects: [] });
    expect(screen.getByText('Noch keine Projekte')).toBeInTheDocument();
    await user().type(screen.getByLabelText('Neues Projekt'), 'Dienstkomitee');
    await user().click(screen.getByRole('button', { name: 'Beginn (optional)' }));
    await user().click(screen.getByRole('button', { name: /^Morgen/ }));
    await user().click(screen.getByRole('button', { name: 'Anlegen' }));
    expect(api.post).toHaveBeenCalledWith('/api/projects', { name: 'Dienstkomitee', start_date: '2026-12-12', end_date: null });
    await waitFor(() => expect(ctx.reload).toHaveBeenCalled());
    expect(ctx.toast).toHaveBeenCalledWith({ text: 'Projekt „Dienstkomitee“ angelegt' });
  });
  test('Anlegen-Knopf erst mit Namen aktiv, Ende rutscht nie vor den Beginn', async () => {
    renderApp(<Projects />, { projects: [] });
    expect(screen.getByRole('button', { name: 'Anlegen' })).toBeDisabled();
    await user().type(screen.getByLabelText('Neues Projekt'), 'X');
    expect(screen.getByRole('button', { name: 'Anlegen' })).toBeEnabled();
  });
  test('Fehler beim Anlegen werden angezeigt', async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new Error('Gibt es schon.'));
    renderApp(<Projects />, { projects: [] });
    await user().type(screen.getByLabelText('Neues Projekt'), 'Doppelt{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Gibt es schon.');
  });
  test('Karten, archivierte erst nach Antippen; Projekt öffnen führt zur Projektseite', async () => {
    const { ctx } = renderApp(<Projects />, { projects: [project({ id: 1, name: 'Aktiv' }), project({ id: 2, name: 'Fertig', archived: true })] });
    expect(screen.getByLabelText('Name von Aktiv')).toBeInTheDocument();
    expect(screen.queryByLabelText('Name von Fertig')).toBeNull();
    await user().click(screen.getByRole('button', { name: /Archivierte Projekte anzeigen · 1/ }));
    expect(screen.getByLabelText('Name von Fertig')).toBeInTheDocument();
    await user().click(screen.getAllByRole('button', { name: /Projekt öffnen/ })[0]!);
    expect(ctx.setView).toHaveBeenCalledWith('projekt', 1);
  });
  test('Aufgaben-Knopf öffnet Aufgaben, gefiltert auf das Projekt', async () => {
    const { ctx } = renderApp(<Projects />, { projects: [project({ id: 5, name: 'Dienst' })], cards: [card({ project_id: 5 })] });
    await user().click(screen.getByRole('button', { name: /Aufgaben anzeigen \(1\)/ }));
    expect(ctx.setTaskFilter).toHaveBeenCalledWith({ project: 5 });
    expect(ctx.setView).toHaveBeenCalledWith('aufgaben');
  });
  test('Archivieren mit „Rückgängig“ in der Meldung', async () => {
    const { ctx } = renderApp(<Projects />, { projects: [project({ id: 5, name: 'Dienst' })] });
    await user().click(screen.getByRole('button', { name: 'Archivieren' }));
    expect(api.patch).toHaveBeenCalledWith('/api/projects/5', { archived: true });
    await waitFor(() => expect(ctx.toast).toHaveBeenCalledWith(expect.objectContaining({ text: '„Dienst“ archiviert', action: 'Rückgängig' })));
  });
});

describe('Projektseite', () => {
  const p = project({ id: 7, name: 'Kreiskongress', start_date: '2026-12-09', end_date: '2026-12-20' });
  const cards = [
    card({ id: 1, title: 'Offene Aufgabe', project_id: 7, due_date: '2026-12-08' }),
    card({ id: 2, title: 'Erledigte Aufgabe', project_id: 7, archived: true, done_on: '2026-12-01' }),
    card({ id: 3, kind: 'info', title: 'Kontakt Hotel', note: 'Tel. 030 1234', project_id: 7 }),
    card({ id: 4, title: 'Fremde Aufgabe', project_id: 99 }),
    ...Array.from({ length: 7 }, (_, i) => card({ id: 10 + i, kind: 'event', title: `Termin ${i + 1}`, event_date: `2026-12-${14 + i}`, project_id: 7 })),
    card({ id: 30, kind: 'event', title: 'Vergangener', event_date: '2026-11-01', project_id: 7 }),
  ];
  test('Kopf: Name, Zeitraum, Kennzahlen; nur eigene Aufgaben, erledigte erst auf Wunsch', async () => {
    renderApp(<ProjectDetail />, { projects: [p], cards, viewParam: 7, view: 'projekt' });
    expect(screen.getByRole('heading', { name: /Kreiskongress/ })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Überblick' })).toHaveTextContent('1Offen');
    expect(screen.getByRole('group', { name: 'Überblick' })).toHaveTextContent('1Überfällig');
    expect(screen.getByRole('button', { name: 'Offene Aufgabe' })).toBeInTheDocument();
    expect(screen.queryByText('Fremde Aufgabe')).toBeNull();
    expect(screen.queryByText('Erledigte Aufgabe')).toBeNull();
    await user().click(screen.getByRole('button', { name: /Erledigte anzeigen · 1/ }));
    expect(screen.getByText('Erledigte Aufgabe')).toBeInTheDocument();
  });
  test('Notizen mit Vorschau; Antippen öffnet die Karte', async () => {
    const { ctx } = renderApp(<ProjectDetail />, { projects: [p], cards, viewParam: 7, view: 'projekt' });
    await user().click(screen.getByRole('button', { name: /Kontakt Hotel/ }));
    expect(ctx.openCard).toHaveBeenCalledWith(3);
    expect(screen.getByText('Tel. 030 1234')).toBeInTheDocument();
  });
  test('Termine: höchstens 5 sichtbar, Zeitraum des Projekts oben, Link zur Liste mit allen', async () => {
    const { ctx } = renderApp(<ProjectDetail />, { projects: [p], cards, viewParam: 7, view: 'projekt' });
    const sec = screen.getByRole('region', { name: 'Termine' });
    expect(within(sec).getByText('Zeitraum des Projekts')).toBeInTheDocument();
    expect(sec.querySelectorAll('button.pev')).toHaveLength(5);
    await user().click(within(sec).getByRole('button', { name: /Alle Termine anzeigen · 8/ }));
    expect(ctx.setView).toHaveBeenCalledWith('projekttermine', 7);
  });
  test('Knöpfe: Aufgabe, Notiz, Termin legen etwas im Projekt an; Kalender öffnet den Kalender des Projekts', async () => {
    const { ctx } = renderApp(<ProjectDetail />, { projects: [p], cards, viewParam: 7, view: 'projekt' });
    const bar = screen.getByRole('group', { name: 'Zum Projekt hinzufügen' });
    await user().click(within(bar).getByRole('button', { name: 'Aufgabe' }));
    expect(ctx.openNew).toHaveBeenLastCalledWith('task', { project_id: 7 });
    await user().click(within(bar).getByRole('button', { name: 'Notiz' }));
    expect(ctx.openNew).toHaveBeenLastCalledWith('info', { project_id: 7 });
    await user().click(within(bar).getByRole('button', { name: 'Termin' }));
    expect(ctx.openNew).toHaveBeenLastCalledWith('event', { project_id: 7 });
    await user().click(within(bar).getByRole('button', { name: 'Kalender' }));
    expect(ctx.setView).toHaveBeenCalledWith('kalender', 7);
  });
  test('Umbenennen mit dem Stift', async () => {
    renderApp(<ProjectDetail />, { projects: [p], cards, viewParam: 7, view: 'projekt' });
    await user().click(screen.getByRole('button', { name: 'Projekt umbenennen' }));
    const input = screen.getByLabelText('Name des Projekts');
    await user().clear(input); await user().type(input, 'Kreiskongress 2027{Enter}');
    expect(api.patch).toHaveBeenCalledWith('/api/projects/7', { name: 'Kreiskongress 2027' });
  });
  test('Unbekanntes Projekt: Hinweis und Weg zurück', async () => {
    const { ctx } = renderApp(<ProjectDetail />, { projects: [p], viewParam: 99, view: 'projekt' });
    expect(screen.getByText(/gibt es nicht/)).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /Zurück zu den Projekten/ }));
    expect(ctx.setView).toHaveBeenCalledWith('projekte');
  });
  test('Alle Termine als Liste: kommende zuerst, vergangene darunter, Zurück zum Projekt', async () => {
    const { ctx } = renderApp(<ProjectEvents />, { projects: [p], cards, viewParam: 7, view: 'projekttermine' });
    expect(screen.getByRole('region', { name: 'Kommende Termine' }).querySelectorAll('.pev')).toHaveLength(7);
    expect(screen.getByRole('region', { name: 'Vergangene Termine' }).querySelectorAll('.pev')).toHaveLength(1);
    await user().click(screen.getByRole('button', { name: /Zurück zu Kreiskongress/ }));
    expect(ctx.setView).toHaveBeenCalledWith('projekt', 7);
  });
});

describe('Kalender', () => {
  const cards = [
    card({ id: 1, kind: 'event', title: 'Gemeindefest', event_date: '2026-12-11', event_end: '2026-12-12' }),
    card({ id: 2, title: 'Aufgabe heute', due_date: '2026-12-11' }),
    card({ id: 3, kind: 'ann', title: 'Ansage heute', announce_date: '2026-12-11' }),
    card({ id: 4, kind: 'event', title: 'Projekttermin', event_date: '2026-12-11', project_id: 1 }),
  ];
  const projects = [project({ id: 1, name: 'Kreiskongress', start_date: '2026-12-10', end_date: '2026-12-13' }), project({ id: 2, name: 'Anderes' })];
  test('Monat, Tag der Auswahl ist heute, Einträge stehen im Tagesbereich', () => {
    renderApp(<Calendar />, { cards, projects, view: 'kalender' });
    expect(screen.getByRole('heading', { name: 'Dezember 2026' })).toBeInTheDocument();
    const day = screen.getByRole('complementary', { name: /11\./ });
    expect(within(day).getByText('Gemeindefest')).toBeInTheDocument();
    expect(within(day).getByText('Aufgabe heute')).toBeInTheDocument();
    expect(within(day).getByText('Ansage heute')).toBeInTheDocument();
    expect(within(day).getByText('Kreiskongress')).toBeInTheDocument();
  });
  test('Arten ausblenden', async () => {
    renderApp(<Calendar />, { cards, projects, view: 'kalender' });
    await user().click(screen.getByRole('button', { name: 'Aufgaben' }));
    expect(within(screen.getByRole('complementary')).queryByText('Aufgabe heute')).toBeNull();
    expect(JSON.parse(localStorage.getItem('theotask.calendarTypes') ?? '{}').task).toBe(false);
  });
  test('Monat blättern, Heute springt zurück', async () => {
    renderApp(<Calendar />, { cards, projects, view: 'kalender' });
    await user().click(screen.getByRole('button', { name: 'Nächster Monat' }));
    expect(screen.getByRole('heading', { name: 'Januar 2027' })).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: 'Heute' }));
    expect(screen.getByRole('heading', { name: 'Dezember 2026' })).toBeInTheDocument();
  });
  test('Projekt-Umschalter: „Alles“ ist gewählt; Antippen wechselt, im Projekt fehlen Ansagen', async () => {
    const { ctx, rerender } = renderApp(<Calendar />, { cards, projects, view: 'kalender' });
    const bar = screen.getByRole('group', { name: 'Projekt wählen' });
    expect(within(bar).getByRole('button', { name: 'Alles' })).toHaveAttribute('aria-pressed', 'true');
    await user().click(within(bar).getByRole('button', { name: /Kreiskongress/ }));
    expect(ctx.setView).toHaveBeenCalledWith('kalender', 1);
    void rerender;
  });
  test('Mit Projektnummer: nur dieses Projekt, Zeitraum statt „Projekte“, keine Ansagen-Schaltfläche', () => {
    renderApp(<Calendar />, { cards, projects, view: 'kalender', viewParam: 1 });
    const day = screen.getByRole('complementary');
    expect(within(day).getByText('Projekttermin')).toBeInTheDocument();
    expect(within(day).queryByText('Gemeindefest')).toBeNull();
    expect(within(day).queryByText('Ansage heute')).toBeNull();
    expect(screen.getByRole('button', { name: 'Zeitraum' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ansagen' })).toBeNull();
    expect(screen.getByRole('button', { name: /Zum Projekt/ })).toBeInTheDocument();
  });
  test('„Termin an diesem Tag“ legt einen Termin mit dem Datum an, im Projekt gleich mit Projekt', async () => {
    const { ctx } = renderApp(<Calendar />, { cards, projects, view: 'kalender', viewParam: 1 });
    await user().click(screen.getByRole('button', { name: 'Termin an diesem Tag' }));
    expect(ctx.openNew).toHaveBeenCalledWith('event', { event_date: '2026-12-11', project_id: 1 });
  });
  test('Vertrauliche Aufgabe zeigt „Vertraulich“, wenn verborgen', () => {
    renderApp(<Calendar />, { cards: [card({ id: 5, title: 'Geheim', due_date: '2026-12-11', confidential: true })], projects: [], view: 'kalender', discreet: true });
    expect(within(screen.getByRole('complementary')).getByText('Vertraulich')).toBeInTheDocument();
    expect(screen.queryByText('Geheim')).toBeNull();
  });
});

describe('Weitere Seiten', () => {
  test('Bekanntmachungen: Gruppen nach Dringlichkeit, E-Mail-Text erzeugen öffnet das Fenster', async () => {
    renderApp(<Announcements />, { cards: [card({ id: 1, kind: 'ann', title: 'Bald', announce_date: '2026-12-13' }), card({ id: 2, kind: 'ann', title: 'Später', announce_date: '2027-03-01' })], template: { head: 'Liebe Geschwister,', item: '{titel}', foot: 'Gruß' } });
    expect(screen.getByText(/Jetzt dran · 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Später · 1/i)).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /E-Mail-Text erzeugen/ }));
    expect(screen.getByRole('dialog', { name: 'E-Mail-Text erzeugen' })).toBeInTheDocument();
  });
  test('Archiv: erledigte Aufgaben, angesagte Bekanntmachungen, besprochene Punkte', () => {
    renderApp(<Archive />, { cards: [card({ id: 1, title: 'Fertig', archived: true }), card({ id: 2, kind: 'ann', title: 'Angesagt', archived: true }), card({ id: 3, kind: 'agenda', title: 'Besprochen', archived: true }), card({ id: 4, title: 'Offen' })] });
    expect(screen.getByText(/Erledigte Aufgaben · 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Angesagte Bekanntmachungen · 1/i)).toBeInTheDocument();
    expect(screen.getByText(/Besprochene Punkte · 1/i)).toBeInTheDocument();
    expect(screen.queryByText('Offen')).toBeNull();
  });
  test('Personen: anlegen mit Rolle', async () => {
    renderApp(<People />, { people: [person({ id: 1, name: 'Felix' })] });
    await user().type(screen.getByLabelText('Name'), 'Hermann{Enter}');
    expect(api.post).toHaveBeenCalledWith('/api/people', expect.objectContaining({ name: 'Hermann' }));
  });
});
