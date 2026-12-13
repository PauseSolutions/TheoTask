// Der einheitliche Eintrag (Aufgabe, Bekanntmachung, Agendapunkt): Anzeige, Fristen, Vertraulich, Erledigen, Schritte
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, within, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Entry from '../src/Entry.tsx';
import { renderApp } from './helpers.tsx';
import { card, step } from './factory.ts';
import { api } from '../src/api.ts';

vi.mock('../src/api.ts', () => ({ api: { post: vi.fn(async () => ({})), get: vi.fn(), patch: vi.fn(), put: vi.fn(), del: vi.fn() } }));

// Freitag, 11.12.2026
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-11T10:00:00')); });
afterEach(() => vi.useRealTimers());
const user = () => userEvent.setup({ delay: null });

describe('Anzeige', () => {
  test('Aufgabe: Titel, Beteiligte, Stand und Frist', () => {
    renderApp(<Entry c={card({ title: 'Saal putzen', person_ids: [2], due_date: '2026-12-20' })} />);
    expect(screen.getByRole('button', { name: 'Saal putzen' })).toBeInTheDocument();
    expect(screen.getByText('Max')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Stand: Offen/ })).toBeInTheDocument();
    expect(screen.getByText(/in 9 Tagen/)).toBeInTheDocument();
  });
  test('Ohne Zuständige steht „Noch niemand zugewiesen“', () => {
    renderApp(<Entry c={card({ person_ids: [] })} />);
    expect(screen.getByText('Noch niemand zugewiesen')).toBeInTheDocument();
  });
  test('Überfällige Aufgabe: Frist hervorgehoben und Verschiebe-Zeile da', () => {
    renderApp(<Entry c={card({ due_date: '2026-12-08' })} />);
    expect(screen.getByText(/seit 3 T\. überfällig/)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Auf ein Datum verschieben' })).toBeInTheDocument();
  });
  test('Zukünftige Aufgabe hat keine Verschiebe-Zeile', () => {
    renderApp(<Entry c={card({ due_date: '2026-12-20' })} />);
    expect(screen.queryByRole('group', { name: 'Auf ein Datum verschieben' })).toBeNull();
  });
  test('Projekt als Chip, mit hideProject nicht', () => {
    const { unmount } = renderApp(<Entry c={card({ project_id: 1 })} />);
    expect(screen.getByText('Kreiskongress')).toBeInTheDocument();
    unmount();
    renderApp(<Entry c={card({ project_id: 1 })} hideProject />);
    expect(screen.queryByText('Kreiskongress')).toBeNull();
  });
  test('Bekanntmachung: Ansagedatum, Agendapunkt: Bezug, erledigter Eintrag: Datum', () => {
    const { unmount } = renderApp(<Entry c={card({ kind: 'ann', announce_date: '2026-12-13' })} />);
    expect(screen.getByText(/Ansage .* · in 2 Tagen/)).toBeInTheDocument();
    unmount();
    const r2 = renderApp(<Entry c={card({ kind: 'agenda', ref: 'Brief vom 3.12.' })} />);
    expect(screen.getByText('Brief vom 3.12.')).toBeInTheDocument();
    r2.unmount();
    renderApp(<Entry c={card({ archived: true, done_on: '2026-12-09' })} />);
    expect(screen.getByText(/Erledigt .*9\. Dez/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wieder öffnen' })).toBeInTheDocument();
  });
  test('Anhänge: Anzahl als Chip', () => {
    renderApp(<Entry c={card({ attachment_count: 3 })} />);
    expect(screen.getByText('3 Anhänge')).toBeInTheDocument();
  });
});

describe('Vertraulich', () => {
  const secret = card({ title: 'Geheimes Gespräch', confidential: true, note: 'Streng geheim', due_date: '2026-12-20', person_ids: [2] });
  test('Mit „Vertraulich verbergen“ keinen Titel, keine Notiz, aber Person und Frist', () => {
    renderApp(<Entry c={secret} />, { discreet: true });
    expect(screen.getByRole('button', { name: 'Vertraulich' })).toBeInTheDocument();
    expect(screen.queryByText('Geheimes Gespräch')).toBeNull();
    expect(screen.queryByText('Streng geheim')).toBeNull();
    expect(screen.getByText('Max')).toBeInTheDocument();
    expect(screen.getByText(/in 9 Tagen/)).toBeInTheDocument();
  });
  test('Ohne den Schalter ist alles sichtbar', () => {
    renderApp(<Entry c={secret} />, { discreet: false });
    expect(screen.getByText('Geheimes Gespräch')).toBeInTheDocument();
    expect(screen.getByText('Streng geheim')).toBeInTheDocument();
  });
});

describe('Bedienung', () => {
  test('Antippen des Titels öffnet die Karte', async () => {
    const { ctx } = renderApp(<Entry c={card({ id: 42, title: 'Öffnen' })} />);
    await user().click(screen.getByRole('button', { name: 'Öffnen' }));
    expect(ctx.openCard).toHaveBeenCalledWith(42);
  });
  test('Klick auf einen Knopf im Eintrag öffnet die Karte nicht zusätzlich', async () => {
    const { ctx } = renderApp(<Entry c={card({ id: 42 })} />);
    await user().click(screen.getByRole('button', { name: /Stand: Offen/ }));
    expect(ctx.openCard).not.toHaveBeenCalled();
    expect(ctx.actions.cycleStatus).toHaveBeenCalled();
  });
  test('Haken: Eintrag wird ausgeblendet, danach erledigt die Aktion die Karte', async () => {
    const c = card({ id: 7, title: 'Haken' });
    const { ctx } = renderApp(<Entry c={c} />);
    await user().click(screen.getByRole('button', { name: 'Erledigt' }));
    expect(ctx.actions.finish).not.toHaveBeenCalled(); // erst nach dem Ausblenden
    await waitFor(() => expect(ctx.actions.finish).toHaveBeenCalledWith(c));
  });
  test('Verschieben auf „Morgen“ in der Zeile unter einer überfälligen Aufgabe', async () => {
    const c = card({ id: 8, due_date: '2026-12-08' });
    const { ctx } = renderApp(<Entry c={c} />);
    await user().click(within(screen.getByRole('group', { name: 'Auf ein Datum verschieben' })).getByRole('button', { name: 'Morgen' }));
    expect(ctx.actions.snooze).toHaveBeenCalledWith(c, '2026-12-12');
  });
  test('Agendapunkt als Aufgabe anlegen ruft die Schnittstelle und lädt neu', async () => {
    const { ctx } = renderApp(<Entry c={card({ id: 9, kind: 'agenda' })} />);
    await user().click(screen.getByRole('button', { name: 'Als Aufgabe anlegen' }));
    expect(api.post).toHaveBeenCalledWith('/api/cards/9/convert');
    expect(ctx.reload).toHaveBeenCalled();
  });
  test('Erledigter Eintrag: Wieder öffnen', async () => {
    const c = card({ id: 10, archived: true });
    const { ctx } = renderApp(<Entry c={c} />);
    await user().click(screen.getByRole('button', { name: 'Wieder öffnen' }));
    expect(ctx.actions.reopen).toHaveBeenCalledWith(c);
  });
  test('Wischen nach rechts erledigt (nur bei offenen Einträgen)', async () => {
    const c = card({ id: 11, title: 'Wischen' });
    const { ctx, container } = renderApp(<Entry c={c} />);
    const el = container.querySelector('article.entry')!;
    fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: 10 }] });
    fireEvent.touchMove(el, { touches: [{ clientX: 150, clientY: 12 }] });
    fireEvent.touchEnd(el);
    await waitFor(() => expect(ctx.actions.finish).toHaveBeenCalledWith(c));
  });
  test('Kurzes oder senkrechtes Wischen erledigt nichts', async () => {
    const { ctx, container } = renderApp(<Entry c={card({ id: 12 })} />);
    const el = container.querySelector('article.entry')!;
    fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: 10 }] });
    fireEvent.touchMove(el, { touches: [{ clientX: 40, clientY: 10 }] });
    fireEvent.touchEnd(el);
    fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: 10 }] });
    fireEvent.touchMove(el, { touches: [{ clientX: 14, clientY: 200 }] });
    fireEvent.touchEnd(el);
    await new Promise((r) => setTimeout(r, 320));
    expect(ctx.actions.finish).not.toHaveBeenCalled();
  });
});

describe('Schritte', () => {
  const withSteps = card({ id: 20, title: 'Bericht', subtasks: [step({ id: 1, title: 'Entwurf', done: true, person_ids: [1] }), step({ id: 2, title: 'Prüfen', person_ids: [2] }), step({ id: 3, title: 'Abgeben', person_ids: [3] })] });
  test('Zeigt den Weg, den aktuellen Schritt und wer gerade dran ist', () => {
    renderApp(<Entry c={withSteps} />);
    expect(screen.getByLabelText('Schritte')).toHaveTextContent('Entwurf›Prüfen›Abgeben');
    expect(screen.getByText('Schritt 2 von 3')).toBeInTheDocument();
    expect(screen.getByText('Max')).toBeInTheDocument();
    expect(screen.queryByText('Uwe')).toBeNull();
  });
  test('Haken erledigt den Schritt, nicht die Aufgabe', async () => {
    const { ctx } = renderApp(<Entry c={withSteps} />);
    await user().click(screen.getByRole('button', { name: 'Schritt erledigt' }));
    expect(ctx.actions.finishStep).toHaveBeenCalledWith(withSteps);
    expect(ctx.actions.finish).not.toHaveBeenCalled();
  });
  test('Beim letzten Schritt verschwindet der Eintrag und die Aktion schließt ab', async () => {
    const last = card({ id: 21, subtasks: [step({ id: 1, done: true }), step({ id: 2, done: false })] });
    const { ctx } = renderApp(<Entry c={last} />);
    await user().click(screen.getByRole('button', { name: 'Schritt erledigt' }));
    await waitFor(() => expect(ctx.actions.finishStep).toHaveBeenCalledWith(last));
  });
  test('Vertrauliche Aufgabe verbirgt auch die Schritte', () => {
    renderApp(<Entry c={{ ...withSteps, confidential: true }} />, { discreet: true });
    expect(screen.queryByLabelText('Schritte')).toBeNull();
    expect(screen.queryByText('Prüfen')).toBeNull();
  });
});
