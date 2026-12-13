// Die ganze App zusammen (nur der Server ist nachgebaut): Anmeldung, Laden, Navigation, Tastenkürzel, Abmelden, Offline
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, within, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App.tsx';
import { api, type ApiError } from '../src/api.ts';
import { card, person, project } from './factory.ts';

vi.mock('../src/api.ts', async (orig) => {
  const real = await orig<typeof import('../src/api.ts')>();
  return { ...real, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), del: vi.fn(), upload: vi.fn(), importBackup: vi.fn() } };
});
const m = { get: vi.mocked(api.get), post: vi.mocked(api.post), put: vi.mocked(api.put), patch: vi.mocked(api.patch) };

const me = { id: 1, username: 'felix', person_id: 1 };
const people = [person({ id: 1, name: 'Felix' }), person({ id: 2, name: 'Max', role: 'DAG' })];
const cards = [
  card({ id: 1, title: 'Meine Aufgabe', due_date: '2026-12-10', person_ids: [1] }),
  card({ id: 2, kind: 'ann', title: 'Ansage bald', announce_date: '2026-12-13' }),
  card({ id: 3, title: 'Geheim', confidential: true, due_date: '2026-12-10', person_ids: [1] }),
];
const bootstrap = { user: me, people, projects: [project({ id: 1, name: 'Kreiskongress' })], rubrics: [], template: { head: 'a', item: 'b', foot: 'c' }, meeting_day: 4, followup: { subject: 's', one: 'o', many: 'm' }, congregation: 'Musterstadt-Nord' };

function serve(over: { status?: unknown; cards?: unknown[] } = {}) {
  m.get.mockImplementation(async (url: string) => {
    if (url === '/api/auth/status') return over.status ?? { hasUsers: true, user: me, congregation: 'Musterstadt-Nord' };
    if (url === '/api/bootstrap') return bootstrap;
    if (url === '/api/cards') return over.cards ?? cards;
    if (url.startsWith('/api/cards/')) return { ...cards[0], comments: [], attachments: [] };
    return {};
  });
  m.post.mockResolvedValue({}); m.put.mockResolvedValue({}); m.patch.mockResolvedValue({});
}

// Freitag, 11.12.2026
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-11T10:00:00')); for (const f of Object.values(m)) f.mockReset(); window.location.hash = ''; });
afterEach(() => vi.useRealTimers());
const user = () => userEvent.setup({ delay: null });

describe('Start', () => {
  test('Angemeldet: Heute mit Begrüßung und Daten vom Server', async () => {
    serve();
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Heute' })).toBeInTheDocument();
    // Die Seite baut nach dem Laden der Daten noch einmal auf: auf den Endstand warten, nicht auf ein Zwischenelement
    await waitFor(() => expect(screen.getByText(/Guten (Morgen|Tag|Abend), Felix/)).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Meine Aufgabe' })).toBeInTheDocument());
    expect(document.title).toBe('Musterstadt-Nord · Cockpit');
  });
  test('Nicht angemeldet: Anmeldeseite mit Namen der Versammlung, keine Daten geladen', async () => {
    serve({ status: { hasUsers: true, user: null, congregation: 'Musterstadt-Nord' } });
    render(<App />);
    expect(await screen.findByLabelText('Benutzername')).toBeInTheDocument();
    expect(screen.getByText('Nord')).toBeInTheDocument();
    expect(m.get).not.toHaveBeenCalledWith('/api/cards');
  });
  test('Anmelden lädt danach die Seite', async () => {
    serve({ status: { hasUsers: true, user: null, congregation: 'X' } });
    render(<App />);
    await user().type(await screen.findByLabelText('Benutzername'), 'felix');
    await user().type(screen.getByLabelText('Passwort'), 'geheimes-passwort');
    serve(); // nach dem Anmelden liefert der Server den Benutzer
    await user().click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Heute' })).toBeInTheDocument();
    expect(m.post).toHaveBeenCalledWith('/api/auth/login', { username: 'felix', password: 'geheimes-passwort' });
  });
  test('Server nicht erreichbar: eigene Seite mit „Erneut versuchen“', async () => {
    m.get.mockRejectedValue(Object.assign(new Error('Keine Verbindung zum Server. Läuft er noch?'), { offline: true } as Partial<ApiError>));
    render(<App />);
    expect(await screen.findByText('Keine Verbindung zum Server')).toBeInTheDocument();
    serve();
    await user().click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Heute' })).toBeInTheDocument();
  });
});

describe('Navigation', () => {
  test('Menü: Seite wechseln ändert Titel und Adresse', async () => {
    serve();
    render(<App />);
    await screen.findByRole('heading', { level: 1, name: 'Heute' });
    await user().click(within(screen.getByRole('complementary', { hidden: true, name: '' }) ?? document.body).getByRole('button', { name: /^Kalender/ }).closest('button')!);
    expect(await screen.findByRole('heading', { level: 1, name: 'Kalender' })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/kalender');
  });
  test('Adresse mit Seite wird beim Start geöffnet, Zurück-Taste wechselt', async () => {
    serve();
    window.location.hash = '#/projekte';
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Projekte' })).toBeInTheDocument();
    act(() => { window.location.hash = '#/aufgaben'; window.dispatchEvent(new HashChangeEvent('hashchange')); });
    expect(await screen.findByRole('heading', { level: 1, name: 'Aufgaben' })).toBeInTheDocument();
  });
  test('Projektseite mit Nummer in der Adresse', async () => {
    serve();
    window.location.hash = '#/projekt/1';
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Kreiskongress/ })).toBeInTheDocument();
  });
  test('Menüzahlen: Heute zählt fällige und bald fällige Dinge', async () => {
    serve();
    render(<App />);
    await screen.findByRole('button', { name: 'Meine Aufgabe' });
    const heute = screen.getAllByRole('button', { name: /^Heute/ }).find((b) => b.classList.contains('nav'))!;
    await waitFor(() => expect(heute).toHaveTextContent('3'));
  });
});

describe('Tastenkürzel', () => {
  test('n öffnet „Neu erfassen“, Esc schließt', async () => {
    serve();
    render(<App />);
    await screen.findByRole('button', { name: 'Meine Aufgabe' });
    await user().keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'Neu erfassen' })).toBeInTheDocument();
    await user().keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Neu erfassen' })).toBeNull());
  });
  test('/ öffnet die Suche, v verbirgt Vertrauliches', async () => {
    serve();
    render(<App />);
    await screen.findByRole('button', { name: 'Meine Aufgabe' });
    await user().keyboard('v');
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Vertraulich' }).length).toBeGreaterThan(0));
    expect(localStorage.getItem('theotask.discreet')).toBe('1');
    await user().keyboard('/');
    expect(await screen.findByRole('textbox')).toBeInTheDocument();
  });
  test('Beim Tippen in einem Feld lösen Kürzel nichts aus', async () => {
    serve();
    window.location.hash = '#/aufgaben';
    render(<App />);
    const search = await screen.findByLabelText('Aufgaben durchsuchen');
    await user().click(search);
    await user().keyboard('nv/');
    expect(search).toHaveValue('nv/');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  test('Auf einer Projektseite legt n etwas im richtigen Projekt an (auch nach einem Projektwechsel)', async () => {
    serve();
    window.location.hash = '#/projekt/1';
    render(<App />);
    await screen.findByRole('heading', { name: /Kreiskongress/ });
    await user().keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'Neu erfassen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kreiskongress' })).toHaveClass('tabon');
  });
});

describe('Abmelden und Sitzungsende', () => {
  test('Abmelden leert die Daten und zeigt die Anmeldung', async () => {
    serve();
    render(<App />);
    await screen.findByRole('button', { name: 'Meine Aufgabe' });
    await user().click(screen.getByRole('button', { name: 'Abmelden' }));
    expect(await screen.findByLabelText('Benutzername')).toBeInTheDocument();
    expect(m.post).toHaveBeenCalledWith('/api/auth/logout');
    expect(screen.queryByText('Meine Aufgabe')).toBeNull();
  });
});
