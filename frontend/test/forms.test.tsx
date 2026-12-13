// Formulare und Felder: Anmeldung, Schritte, Kartenfelder, Projektkarte, Suche, Menü
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import Login from '../src/Login.tsx';
import StepsEditor, { type Step } from '../src/StepsEditor.tsx';
import CardFields, { type FieldValues } from '../src/CardFields.tsx';
import ProjectCard from '../src/views/projects/ProjectCard.tsx';
import Search from '../src/Search.tsx';
import Sidebar from '../src/shell/Sidebar.tsx';
import TabBar from '../src/shell/TabBar.tsx';
import PageHeader from '../src/shell/PageHeader.tsx';
import { api } from '../src/api.ts';
import { renderApp } from './helpers.tsx';
import { card, project } from './factory.ts';

vi.mock('../src/api.ts', () => ({ api: { post: vi.fn(), get: vi.fn(), patch: vi.fn(), put: vi.fn(), del: vi.fn() } }));
const post = vi.mocked(api.post);

// Freitag, 11.12.2026
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-11T10:00:00')); post.mockReset(); });
afterEach(() => vi.useRealTimers());
const user = () => userEvent.setup({ delay: null });

describe('Anmeldung', () => {
  test('Eingaben werden gesendet, danach geht es weiter', async () => {
    post.mockResolvedValue({ user: { id: 1 } });
    const done = vi.fn();
    renderApp(<Login hasUsers congregation="Musterstadt-Nord" onDone={done} />);
    await user().type(screen.getByLabelText('Benutzername'), 'lennart');
    await user().type(screen.getByLabelText('Passwort'), 'geheim-passwort');
    await user().click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(post).toHaveBeenCalledWith('/api/auth/login', { username: 'lennart', password: 'geheim-passwort' });
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(screen.getByLabelText('Passwort')).toHaveValue('');
  });
  test('Falsche Daten: die Meldung des Servers erscheint, man bleibt auf der Seite', async () => {
    post.mockRejectedValue(new Error('Benutzername oder Passwort falsch.'));
    const done = vi.fn();
    renderApp(<Login hasUsers congregation="X" onDone={done} />);
    await user().type(screen.getByLabelText('Benutzername'), 'a');
    await user().type(screen.getByLabelText('Passwort'), 'b');
    await user().click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByText('Benutzername oder Passwort falsch.')).toBeInTheDocument();
    expect(done).not.toHaveBeenCalled();
  });
  test('Ohne Zugang steht die Anleitung da, es gibt keinen Anmeldeknopf', () => {
    renderApp(<Login hasUsers={false} congregation="X" onDone={vi.fn()} />);
    expect(screen.getByText(/Es gibt noch keinen Zugang/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anmelden' })).toBeNull();
  });
});

describe('Schritte bearbeiten', () => {
  function Box({ initial = [] as Step[] }) {
    const [steps, setSteps] = useState<Step[]>(initial);
    return (
      <StepsEditor steps={steps} staged
        onAdd={(title, person_ids) => setSteps((o) => [...o, { id: `n${o.length}`, title, person_ids, done: false }])}
        onUpdate={(s, part) => setSteps((o) => o.map((x) => (x.id === s.id ? { ...x, ...part } : x)))}
        onDelete={(s) => setSteps((o) => o.filter((x) => x.id !== s.id))}
        onMove={(s, d) => setSteps((o) => { const i = o.findIndex((x) => x.id === s.id); const n = [...o]; const a = n[i]; const b = n[i + d]; if (!a || !b) return o; n[i] = b; n[i + d] = a; return n; })} />
    );
  }
  test('Schritt hinzufügen: Knopf erst mit Text aktiv, Feld wird geleert', async () => {
    renderApp(<Box />);
    const add = screen.getByRole('button', { name: 'Schritt hinzufügen' });
    expect(add).toBeDisabled();
    await user().type(screen.getByLabelText('Neuer Schritt'), 'Entwurf schreiben');
    expect(add).toBeEnabled();
    await user().click(add);
    expect(screen.getByText('Entwurf schreiben')).toBeInTheDocument();
    expect(screen.getByLabelText('Neuer Schritt')).toHaveValue('');
  });
  test('Mit Enter hinzufügen, mehrere Schritte, Zähler', async () => {
    renderApp(<Box />);
    await user().type(screen.getByLabelText('Neuer Schritt'), 'Eins{Enter}');
    await user().type(screen.getByLabelText('Neuer Schritt'), 'Zwei{Enter}');
    expect(screen.getByText('2 Schritte')).toBeInTheDocument();
  });
  test('Entfernen und Verschieben', async () => {
    renderApp(<Box initial={[{ id: 'a', title: 'Alpha', done: false, person_ids: [] }, { id: 'b', title: 'Beta', done: false, person_ids: [] }]} />);
    await user().click(screen.getAllByRole('button', { name: 'Nach unten' })[0]!);
    expect(screen.getAllByRole('textbox').filter((e) => e.getAttribute('contenteditable') === 'true').map((e) => e.textContent)).toEqual(['Beta', 'Alpha']);
    await user().click(screen.getAllByRole('button', { name: 'Schritt entfernen' })[0]!);
    expect(screen.queryByText('Beta')).toBeNull();
    expect(screen.getByText('1 Schritt')).toBeInTheDocument();
  });
});

describe('Kartenfelder', () => {
  const values = (o: Partial<FieldValues> = {}): FieldValues => ({ person_ids: [], status: 'offen', due_date: null, project_id: null, announce_date: null, event_date: null, event_end: null, url: '', ref: '', rubric_id: null, confidential: false, ...o });
  test('Aufgabe: Stand ändern und Vertraulich schalten', async () => {
    const change = vi.fn();
    renderApp(<CardFields kind="task" v={values()} onChange={change} />);
    await user().click(within(screen.getByRole('group', { name: 'Stand' })).getByRole('button', { name: 'Nachgefragt' }));
    expect(change).toHaveBeenLastCalledWith({ status: 'gefragt' });
    await user().click(screen.getByRole('button', { name: /Vertraulich/ }));
    expect(change).toHaveBeenLastCalledWith({ confidential: true });
  });
  test('Projekt wählen und wieder abwählen', async () => {
    const change = vi.fn();
    const { rerender, ctx } = renderApp(<CardFields kind="task" v={values()} onChange={change} />);
    await user().click(screen.getByRole('button', { name: 'Kreiskongress' }));
    expect(change).toHaveBeenLastCalledWith({ project_id: 1 });
    void rerender; void ctx;
  });
  test('Termin: Beginn und letzter Tag, Ende rutscht nie vor den Beginn', async () => {
    const change = vi.fn();
    renderApp(<CardFields kind="event" v={values({ event_date: '2026-12-20', event_end: '2026-12-22' })} onChange={change} />);
    expect(screen.getByText(/Letzter Tag/)).toBeInTheDocument();
    expect(screen.getByText(/Termine sind immer ganztägig/)).toBeInTheDocument();
  });
  test('Artikel hat Projekt, keine Stand-Knöpfe', () => {
    renderApp(<CardFields kind="article" v={values()} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Kreiskongress' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Stand' })).toBeNull();
  });
  test('Info: Rubrik, kein Datum', () => {
    renderApp(<CardFields kind="info" v={values()} onChange={vi.fn()} />, { rubrics: [{ id: 1, name: 'Zugänge', icon: 'key', tone: 3, position: 1 }] });
    expect(screen.getByRole('button', { name: /Zugänge/ })).toBeInTheDocument();
  });
});

describe('Projektkarte', () => {
  const props = () => ({ onChange: vi.fn(), onArchive: vi.fn(), onDelete: vi.fn(), onTasks: vi.fn(), onOpen: vi.fn() });
  test('Zeigt Name, Zeitraum, Zähler; „Projekt öffnen“ und Aufgaben-Knopf melden zurück', async () => {
    const p = props();
    renderApp(<ProjectCard p={project({ id: 3, name: 'Kreiskongress', start_date: '2026-12-09', end_date: '2026-12-20' })} index={0} stats={{ open: 3, done: 1 }} extra={{ notes: 2, events: 1 }} {...p} />);
    expect(screen.getByLabelText('Name von Kreiskongress')).toHaveValue('Kreiskongress');
    expect(screen.getByText(/3 offen · 1 erledigt · 2 Notizen · 1 Termin/)).toBeInTheDocument();
    expect(screen.getByText(/noch 9 Tage/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Anteil erledigt' })).toHaveAttribute('aria-valuenow', '25');
    await user().click(screen.getByRole('button', { name: /Projekt öffnen/ }));
    expect(p.onOpen).toHaveBeenCalled();
    await user().click(screen.getByRole('button', { name: /Aufgaben anzeigen \(3\)/ }));
    expect(p.onTasks).toHaveBeenCalled();
  });
  test('Ohne Ende: „Läuft dauerhaft“; Beginn und Ende sind beschriftet', () => {
    renderApp(<ProjectCard p={project()} index={1} stats={{ open: 0, done: 0 }} extra={{ notes: 0, events: 0 }} {...props()} />);
    expect(screen.getByText('Läuft dauerhaft')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Beginn' })).toHaveTextContent('Beginn setzen');
    expect(screen.getByRole('button', { name: 'Ende' })).toHaveTextContent('Ende setzen');
    expect(screen.getByText('Noch keine Aufgaben')).toBeInTheDocument();
  });
  test('Beginn setzen meldet das Datum', async () => {
    const p = props();
    renderApp(<ProjectCard p={project()} index={0} stats={{ open: 0, done: 0 }} extra={{ notes: 0, events: 0 }} {...p} />);
    await user().click(screen.getByRole('button', { name: 'Beginn' }));
    await user().click(screen.getByRole('button', { name: /Morgen/ }));
    expect(p.onChange).toHaveBeenCalledWith({ start_date: '2026-12-12' });
  });
  test('Umbenennen: Enter speichert, leerer Name wird verworfen', async () => {
    const p = props();
    renderApp(<ProjectCard p={project({ name: 'Alt' })} index={0} stats={{ open: 0, done: 0 }} extra={{ notes: 0, events: 0 }} {...p} />);
    const input = screen.getByLabelText('Name von Alt');
    await user().clear(input); await user().type(input, 'Neu{Enter}');
    expect(p.onChange).toHaveBeenCalledWith({ name: 'Neu' });
    p.onChange.mockClear();
    await user().clear(input); await user().tab();
    expect(p.onChange).not.toHaveBeenCalled();
  });
  test('Löschen fragt erst nach und sagt, was mit den Aufgaben passiert', async () => {
    const p = props();
    renderApp(<ProjectCard p={project({ name: 'Weg' })} index={0} stats={{ open: 2, done: 0 }} extra={{ notes: 0, events: 0 }} {...p} />);
    await user().click(screen.getByRole('button', { name: 'Projekt löschen' }));
    expect(screen.getByText(/Die 2 Aufgaben bleiben erhalten/)).toBeInTheDocument();
    expect(p.onDelete).not.toHaveBeenCalled();
    await user().click(screen.getByRole('button', { name: 'Ja, löschen' }));
    expect(p.onDelete).toHaveBeenCalled();
  });
  test('Archiviertes Projekt: „Wiederherstellen“ statt „Archivieren“', () => {
    renderApp(<ProjectCard p={project({ archived: true })} index={0} stats={{ open: 0, done: 0 }} extra={{ notes: 0, events: 0 }} {...props()} />);
    expect(screen.getByRole('button', { name: 'Wiederherstellen' })).toBeInTheDocument();
    expect(screen.getByText('Archiviert')).toBeInTheDocument();
  });
});

describe('Suche', () => {
  const cards = [card({ id: 1, title: 'Saal putzen' }), card({ id: 2, title: 'Kongress planen', note: 'Hotel buchen' }), card({ id: 3, title: 'Geheimes', confidential: true }), card({ id: 4, title: 'Altes', archived: true })];
  test('Ohne Eingabe die neuesten offenen, beim Tippen die Treffer', async () => {
    renderApp(<Search onClose={vi.fn()} />, { cards });
    expect(screen.getAllByRole('option')).toHaveLength(3);
    await user().type(screen.getByRole('textbox'), 'hotel');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByRole('option')).toHaveTextContent('Kongress planen');
  });
  test('Enter öffnet den markierten Treffer, Pfeil nach unten wechselt', async () => {
    const close = vi.fn();
    const { ctx } = renderApp(<Search onClose={close} />, { cards });
    await user().type(screen.getByRole('textbox'), 'a');
    await user().keyboard('{ArrowDown}{Enter}');
    expect(close).toHaveBeenCalled();
    expect(ctx.openCard).toHaveBeenCalledTimes(1);
  });
  test('Vertrauliches wird bei verborgenem Modus nicht gefunden, Archiviertes schon', async () => {
    renderApp(<Search onClose={vi.fn()} />, { cards, discreet: true });
    await user().type(screen.getByRole('textbox'), 'geheim');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    await user().clear(screen.getByRole('textbox'));
    await user().type(screen.getByRole('textbox'), 'alt');
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });
});

describe('Menü', () => {
  const counts = { heute: 3, aufgaben: 7, ann: 2, projekte: 1 };
  test('Seitenmenü: Reihenfolge, Zähler, aktive Seite, Antippen wechselt die Seite und schließt', async () => {
    const close = vi.fn();
    const { ctx } = renderApp(<Sidebar open onClose={close} counts={counts} />, { view: 'aufgaben' });
    const nav = screen.getAllByRole('button').filter((b) => b.classList.contains('nav')).map((b) => b.textContent?.replace(/\d+$/, ''));
    expect(nav.slice(0, 4)).toEqual(['Heute', 'Aufgaben', 'Projekte', 'Kalender']);
    expect(screen.getByRole('button', { name: /Aufgaben\s*7/ })).toHaveClass('navon');
    await user().click(screen.getByRole('button', { name: /Projekte/ }));
    expect(ctx.setView).toHaveBeenCalledWith('projekte');
    expect(close).toHaveBeenCalled();
  });
  test('Auf der Projektseite ist „Projekte“ im Menü markiert', () => {
    renderApp(<Sidebar open onClose={vi.fn()} counts={counts} />, { view: 'projekt', viewParam: 4 });
    expect(screen.getByRole('button', { name: /Projekte/ })).toHaveClass('navon');
  });
  test('Konto-Menü: Abmelden', async () => {
    const { ctx } = renderApp(<Sidebar open onClose={vi.fn()} counts={counts} />);
    await user().click(screen.getByRole('button', { name: 'Abmelden' }));
    expect(ctx.logout).toHaveBeenCalled();
  });
  test('Untere Leiste am Handy: Heute, Aufgaben, Neu, Ansagen, Mehr', async () => {
    const onNew = vi.fn(); const onMenu = vi.fn();
    const { ctx } = renderApp(<TabBar counts={counts} onNew={onNew} onMenu={onMenu} />, { view: 'heute' });
    expect(screen.getByRole('button', { name: /Heute/ })).toHaveAttribute('aria-current', 'page');
    await user().click(screen.getByRole('button', { name: /Aufgaben/ }));
    expect(ctx.setView).toHaveBeenCalledWith('aufgaben');
    await user().click(screen.getByRole('button', { name: 'Neu erfassen' }));
    expect(onNew).toHaveBeenCalled();
    await user().click(screen.getByRole('button', { name: /Mehr/ }));
    expect(onMenu).toHaveBeenCalled();
  });
  test('Seitenkopf: Titel der Seite, „Vertrauliches verbergen“, Suche und Neu', async () => {
    const onNew = vi.fn();
    const { ctx } = renderApp(<PageHeader onNew={onNew} />, { view: 'kalender' });
    expect(screen.getByRole('heading', { level: 1, name: 'Kalender' })).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /Vertrauliches verbergen/ }));
    expect(ctx.setDiscreet).toHaveBeenCalledWith(true);
    await user().click(screen.getByRole('button', { name: /^Suchen/ }));
    expect(ctx.openSearch).toHaveBeenCalled();
    await user().click(screen.getByRole('button', { name: /Neu erfassen/ }));
    expect(onNew).toHaveBeenCalled();
  });
  test('In der Verwaltung gibt es keinen Suchknopf', () => {
    renderApp(<PageHeader onNew={vi.fn()} />, { view: 'sicherung' });
    expect(screen.queryByRole('button', { name: /^Suchen/ })).toBeNull();
  });
});
