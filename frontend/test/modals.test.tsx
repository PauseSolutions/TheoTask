// Die beiden großen Fenster: Neu erfassen und Karte öffnen
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NewModal from '../src/NewModal.tsx';
import CardModal from '../src/CardModal.tsx';
import { api } from '../src/api.ts';
import { renderApp } from './helpers.tsx';
import { card, step } from './factory.ts';
import type { CardDetail } from '../../shared/types.ts';

vi.mock('../src/api.ts', () => ({ api: { post: vi.fn(), get: vi.fn(), patch: vi.fn(), put: vi.fn(), del: vi.fn(), upload: vi.fn() } }));
const m = { post: vi.mocked(api.post), get: vi.mocked(api.get), patch: vi.mocked(api.patch), put: vi.mocked(api.put), del: vi.mocked(api.del), upload: vi.mocked(api.upload) };

// Freitag, 11.12.2026
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-11T10:00:00'));
  for (const f of Object.values(m)) f.mockReset();
  m.post.mockResolvedValue({ id: 55 }); m.patch.mockResolvedValue({}); m.upload.mockResolvedValue([]); m.del.mockResolvedValue({}); m.put.mockResolvedValue({});
});
afterEach(() => vi.useRealTimers());
const user = () => userEvent.setup({ delay: null });
const bodyOf = (n = 0) => m.post.mock.calls.filter((c) => c[0] === '/api/cards')[n]![1] as Record<string, unknown>;

describe('Neu erfassen', () => {
  test('Aufgabe: „Ich“ ist vorausgewählt, Enter speichert, Fenster schließt, Meldung mit „Öffnen“', async () => {
    const close = vi.fn();
    const { ctx } = renderApp(<NewModal initial="task" onClose={close} />);
    expect(screen.getByRole('tab', { name: 'Aufgabe' })).toHaveAttribute('aria-selected', 'true');
    await user().type(screen.getByLabelText('Titel'), 'Saal putzen{Enter}');
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(bodyOf()).toMatchObject({ kind: 'task', title: 'Saal putzen', person_ids: [1], status: 'offen', confidential: false, project_id: null });
    expect(ctx.reload).toHaveBeenCalled();
    expect(ctx.toast).toHaveBeenCalledWith(expect.objectContaining({ text: 'Aufgabe angelegt', action: 'Öffnen' }));
  });
  test('Schnellerfassung: @Person, #Projekt und Datum aus der Zeile', async () => {
    renderApp(<NewModal initial="task" onClose={vi.fn()} />);
    await user().type(screen.getByLabelText('Titel'), 'Saal putzen @Max #Kreis morgen{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalled());
    expect(bodyOf()).toMatchObject({ title: 'Saal putzen', person_ids: [1, 2], project_id: 1, due_date: '2026-12-12' });
  });
  test('Die erkannten Angaben erscheinen vor dem Speichern als Chips', async () => {
    renderApp(<NewModal initial="task" onClose={vi.fn()} />);
    await user().type(screen.getByLabelText('Titel'), 'Test @Max #Kreis morgen');
    const chips = document.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(within(chips).getByText('Max')).toBeInTheDocument();
    expect(within(chips).getByText('Kreiskongress')).toBeInTheDocument();
    expect(within(chips).getByText(/morgen/)).toBeInTheDocument();
  });
  test('Ohne Titel passiert nichts, der Knopf ist gesperrt', async () => {
    renderApp(<NewModal initial="task" onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Speichern/ })).toBeDisabled();
    await user().type(screen.getByLabelText('Titel'), '{Enter}');
    expect(m.post).not.toHaveBeenCalled();
  });
  test('Termin: ganztägig, Beginn heute, ohne Person; Projekt aus der Vorgabe', async () => {
    renderApp(<NewModal initial="event" preset={{ project_id: 1 }} onClose={vi.fn()} />);
    await user().type(screen.getByLabelText('Titel'), 'Kreiskongress{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalled());
    expect(bodyOf()).toMatchObject({ kind: 'event', title: 'Kreiskongress', event_date: '2026-12-11', project_id: 1, person_ids: [] });
    expect(bodyOf()).not.toHaveProperty('event_end');
  });
  test('Termin aus dem Kalender: Datum der Vorgabe', async () => {
    renderApp(<NewModal initial="event" preset={{ event_date: '2026-12-24' }} onClose={vi.fn()} />);
    await user().type(screen.getByLabelText('Titel'), 'Heiligabend{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalled());
    expect(bodyOf()).toMatchObject({ event_date: '2026-12-24' });
  });
  test('Art wechseln: jede Art legt ihre eigenen Felder an', async () => {
    renderApp(<NewModal initial="task" onClose={vi.fn()} />);
    await user().click(screen.getByRole('tab', { name: 'Info' }));
    await user().type(screen.getByLabelText('Titel'), 'WLAN-Zugang{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalled());
    expect(bodyOf()).toMatchObject({ kind: 'info', title: 'WLAN-Zugang', person_ids: [], rubric_id: null, confidential: false });
  });
  test('Artikel: Link einfügen wird zum Link, nicht zum Titel', async () => {
    renderApp(<NewModal initial="article" onClose={vi.fn()} />);
    await user().click(screen.getByLabelText('Titel'));
    await user().paste('https://wol.jw.org/de/wol/d/r10/x');
    expect(screen.getByLabelText('Link')).toHaveValue('https://wol.jw.org/de/wol/d/r10/x');
    expect(screen.getByLabelText('Titel')).toHaveValue('');
    await user().type(screen.getByLabelText('Titel'), 'Mein Artikel{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalled());
    expect(bodyOf()).toMatchObject({ kind: 'article', title: 'Mein Artikel', url: 'https://wol.jw.org/de/wol/d/r10/x' });
  });
  test('Bekanntmachung: Ansage am nächsten Zusammenkunftstag, Agendapunkt mit Bezug', async () => {
    const { unmount } = renderApp(<NewModal initial="ann" onClose={vi.fn()} />);
    await user().type(screen.getByLabelText('Titel'), 'Kongress{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalled());
    expect(bodyOf()).toMatchObject({ kind: 'ann', announce_date: '2026-12-17' });
    unmount();
    m.post.mockClear();
    renderApp(<NewModal initial="agenda" onClose={vi.fn()} />);
    await user().type(screen.getByLabelText('Titel'), 'Brief{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalled());
    expect(bodyOf()).toMatchObject({ kind: 'agenda', ref: '' });
  });
  test('Schritte werden nach der Karte angelegt, Dateien hochgeladen', async () => {
    renderApp(<NewModal initial="task" onClose={vi.fn()} />);
    await user().type(screen.getByLabelText('Titel'), 'Bericht');
    await user().type(screen.getByLabelText('Neuer Schritt'), 'Entwurf{Enter}');
    const file = new File(['x'], 'plan.pdf', { type: 'application/pdf' });
    await user().upload(document.querySelector('input[type=file]') as HTMLInputElement, file);
    expect(screen.getByText('plan.pdf')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /Speichern/ }));
    await waitFor(() => expect(m.upload).toHaveBeenCalled());
    expect(m.post).toHaveBeenCalledWith('/api/cards/55/subtasks', { title: 'Entwurf', person_ids: [] });
    expect(m.upload).toHaveBeenCalledWith('/api/cards/55/attachments', [file]);
  });
  test('Fehler vom Server bleiben im Fenster stehen', async () => {
    m.post.mockRejectedValueOnce(new Error('Ungültiges Feld: title'));
    const close = vi.fn();
    renderApp(<NewModal initial="task" onClose={close} />);
    await user().type(screen.getByLabelText('Titel'), 'X{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ungültiges Feld: title');
    expect(close).not.toHaveBeenCalled();
  });
  test('Esc schließt, wenn nichts eingegeben ist', async () => {
    const close = vi.fn();
    renderApp(<NewModal initial="task" onClose={close} />);
    await user().type(screen.getByLabelText('Titel'), '{Escape}');
    expect(close).toHaveBeenCalled();
  });
  test('Schließen mit Eingabe fragt nach: nichts geht still verloren', async () => {
    const close = vi.fn();
    renderApp(<NewModal initial="task" onClose={close} />);
    await user().type(screen.getByLabelText('Titel'), 'Saal putzen');
    await user().click(screen.getByRole('button', { name: 'Dialog schließen' }));
    expect(close).not.toHaveBeenCalled();
    const ask = screen.getByRole('alertdialog', { name: 'Noch nicht gespeichert' });
    expect(ask).toHaveTextContent('„Saal putzen“ ist noch nicht angelegt');
    // Weiter bearbeiten: Frage weg, Eingabe bleibt
    await user().click(within(ask).getByRole('button', { name: 'Weiter bearbeiten' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByLabelText('Titel')).toHaveValue('Saal putzen');
    // Esc in der Frage = weiter bearbeiten
    await user().click(screen.getByRole('button', { name: 'Schließen (Esc)' }));
    await user().keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(close).not.toHaveBeenCalled();
    // Verwerfen schließt
    await user().click(screen.getByRole('button', { name: 'Schließen (Esc)' }));
    await user().click(screen.getByRole('button', { name: 'Verwerfen' }));
    expect(close).toHaveBeenCalledTimes(1);
  });
  test('Schließen mit Eingabe: „Speichern“ legt die Karte an', async () => {
    m.post.mockResolvedValue({ id: 77 });
    const close = vi.fn();
    renderApp(<NewModal initial="task" onClose={close} />);
    await user().type(screen.getByLabelText('Titel'), 'Saal putzen');
    await user().click(screen.getByRole('button', { name: 'Schließen (Esc)' }));
    await user().click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(m.post).toHaveBeenCalledWith('/api/cards', expect.objectContaining({ kind: 'task', title: 'Saal putzen' })));
    await waitFor(() => expect(close).toHaveBeenCalled());
  });
  test('Nur Beschreibung ohne Titel: Rückfrage ohne Speichern-Knopf', async () => {
    const close = vi.fn();
    renderApp(<NewModal initial="task" onClose={close} />);
    await user().upload(document.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'plan.pdf', { type: 'application/pdf' }));
    await user().click(screen.getByRole('button', { name: 'Schließen (Esc)' }));
    const ask = screen.getByRole('alertdialog');
    expect(within(ask).queryByRole('button', { name: 'Speichern' })).toBeNull();
    expect(within(ask).getByRole('button', { name: 'Verwerfen' })).toBeInTheDocument();
  });
});

const detail = (o: Partial<CardDetail> = {}): CardDetail => ({ ...card({ id: 9, title: 'Saal putzen', note: 'Mit Eimer', person_ids: [2] }), comments: [], attachments: [], ...o });

describe('Karte öffnen', () => {
  test('Lädt die Karte, zeigt Titel, Art und Notiz', async () => {
    m.get.mockResolvedValue(detail());
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    expect(await screen.findByDisplayValue('Saal putzen')).toBeInTheDocument();
    expect(screen.getByText('Aufgabe')).toBeInTheDocument();
    expect(m.get).toHaveBeenCalledWith('/api/cards/9');
    expect(screen.getByText('Mit Eimer')).toBeInTheDocument();
  });
  test('Karte, die es nicht gibt: Fenster schließt sich', async () => {
    m.get.mockRejectedValue(new Error('Nicht gefunden.'));
    const close = vi.fn();
    renderApp(<CardModal id={404} onClose={close} />);
    await waitFor(() => expect(close).toHaveBeenCalled());
  });
  test('Titel ändern und das Feld verlassen speichert', async () => {
    m.get.mockResolvedValue(detail());
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    const t = await screen.findByLabelText('Titel');
    await user().clear(t); await user().type(t, 'Saal gründlich putzen'); await user().tab();
    await waitFor(() => expect(m.patch).toHaveBeenCalledWith('/api/cards/9', { title: 'Saal gründlich putzen' }));
  });
  test('Leerer Titel wird nicht gespeichert', async () => {
    m.get.mockResolvedValue(detail());
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    const t = await screen.findByLabelText('Titel');
    await user().clear(t); await user().tab();
    expect(m.patch).not.toHaveBeenCalled();
  });
  test('„Erledigt“ archiviert die Aufgabe und schließt', async () => {
    m.get.mockResolvedValue(detail());
    const close = vi.fn();
    const { ctx } = renderApp(<CardModal id={9} onClose={close} />);
    await user().click(await screen.findByRole('button', { name: /Erledigt/ }));
    await waitFor(() => expect(ctx.actions.finish).toHaveBeenCalled());
    expect(close).toHaveBeenCalled();
  });
  test('Erledigte Karte: „Wieder öffnen“', async () => {
    m.get.mockResolvedValue(detail({ archived: true, done_on: '2026-12-01' }));
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    expect(await screen.findByText(/Archiviert/)).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /Wieder öffnen/ }));
    await waitFor(() => expect(m.patch).toHaveBeenCalledWith('/api/cards/9', expect.objectContaining({ archived: false })));
  });
  test('Löschen fragt nach, löscht, schließt', async () => {
    m.get.mockResolvedValue(detail());
    const close = vi.fn();
    const { ctx } = renderApp(<CardModal id={9} onClose={close} />);
    await user().click(await screen.findByRole('button', { name: 'Karte löschen' }));
    expect(m.del).not.toHaveBeenCalled();
    await user().click(screen.getByRole('button', { name: 'Ja, löschen' }));
    await waitFor(() => expect(m.del).toHaveBeenCalledWith('/api/cards/9'));
    expect(close).toHaveBeenCalled();
    expect(ctx.reload).toHaveBeenCalled();
  });
  test('Löschen abbrechen', async () => {
    m.get.mockResolvedValue(detail());
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    await user().click(await screen.findByRole('button', { name: 'Karte löschen' }));
    await user().click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(m.del).not.toHaveBeenCalled();
    expect(screen.queryByText(/Endgültig löschen/)).toBeNull();
  });
  test('Nachfragen nur bei Aufgaben, die anderen gehören', async () => {
    m.get.mockResolvedValue(detail({ person_ids: [2] }));
    const { ctx, unmount } = renderApp(<CardModal id={9} onClose={vi.fn()} />);
    await user().click(await screen.findByRole('button', { name: /nachfragen/i }));
    expect(ctx.openFollowUp).toHaveBeenCalled();
    unmount();
    m.get.mockResolvedValue(detail({ person_ids: [1] }));
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    await screen.findByLabelText('Titel');
    expect(screen.queryByRole('button', { name: /nachfragen/i })).toBeNull();
  });
  test('Aufgabe zeigt Schritte und Verlauf, Bekanntmachung den Text der Bekanntmachung', async () => {
    m.get.mockResolvedValue(detail({ subtasks: [step({ id: 1, title: 'Entwurf' })], comments: [{ id: 1, kind: 'history', text: 'Angelegt', created_at: '2026-12-01T10:00:00Z' }] }));
    const { unmount } = renderApp(<CardModal id={9} onClose={vi.fn()} />);
    expect(await screen.findByText('Entwurf')).toBeInTheDocument();
    expect(screen.getByText('Verlauf')).toBeInTheDocument();
    expect(screen.getByText('Angelegt')).toBeInTheDocument();
    unmount();
    m.get.mockResolvedValue(detail({ kind: 'ann', subtasks: [] }));
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    expect(await screen.findByText('Text der Bekanntmachung')).toBeInTheDocument();
    expect(screen.queryByText('Verlauf')).toBeNull();
  });
  test('Kommentar schreiben', async () => {
    m.get.mockResolvedValue(detail({ kind: 'info' }));
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    await user().type(await screen.findByLabelText('Kommentar'), 'Bitte prüfen{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalledWith('/api/cards/9/comments', { text: 'Bitte prüfen' }));
  });
  test('Anhänge: Dateiliste mit Größe, Entfernen, Bild als Vorschaubild', async () => {
    m.get.mockResolvedValue(detail({ attachments: [
      { id: 1, filename: 'plan.pdf', mime: 'application/octet-stream', size: 2048, created_at: '2026-12-01T10:00:00Z' },
      { id: 2, filename: 'foto.png', mime: 'image/png', size: 100, created_at: '2026-12-01T10:00:00Z' },
    ] }));
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    expect(await screen.findByText('plan.pdf')).toBeInTheDocument();
    expect(screen.getByText('2 KB')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Bilder' })).toBeInTheDocument();
    await user().click(within(screen.getByText('plan.pdf').closest('div.row') as HTMLElement).getByRole('button', { name: 'Entfernen' }));
    await waitFor(() => expect(m.del).toHaveBeenCalledWith('/api/attachments/1'));
  });
  test('Vorschau eines Bildes und Blättern zwischen Bildern', async () => {
    m.get.mockResolvedValue(detail({ attachments: [
      { id: 2, filename: 'a.png', mime: 'image/png', size: 1, created_at: '2026-12-01T10:00:00Z' },
      { id: 3, filename: 'b.png', mime: 'image/png', size: 1, created_at: '2026-12-01T10:00:00Z' },
    ] }));
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    const gallery = await screen.findByRole('list', { name: 'Bilder' });
    await user().click(within(gallery).getAllByRole('button', { name: /ansehen/ })[0]!);
    expect(screen.getAllByRole('img', { name: 'a.png' })).toHaveLength(2); // Vorschaubild und große Vorschau
    expect(screen.getAllByRole('img', { name: 'a.png' })[1]!.getAttribute('src')).toContain('/api/attachments/2?inline=1');
    await user().click(screen.getByRole('button', { name: 'Nächstes Bild' }));
    expect(screen.getAllByRole('img', { name: 'b.png' })).toHaveLength(2);
    await user().click(screen.getByRole('button', { name: 'Vorschau schließen' }));
    expect(screen.getAllByRole('img', { name: 'b.png' })).toHaveLength(1);
  });
  test('Datei hochladen', async () => {
    m.get.mockResolvedValue(detail());
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    await screen.findByLabelText('Titel');
    const file = new File(['x'], 'neu.txt');
    await user().upload(document.querySelector('input[type=file]') as HTMLInputElement, file);
    await waitFor(() => expect(m.upload).toHaveBeenCalledWith('/api/cards/9/attachments', [file]));
  });
  test('Agendapunkt als Aufgabe anlegen', async () => {
    m.get.mockResolvedValue(detail({ kind: 'agenda' }));
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    await user().click(await screen.findByRole('button', { name: /Als Aufgabe anlegen/ }));
    await waitFor(() => expect(m.post).toHaveBeenCalledWith('/api/cards/9/convert'));
  });
  test('Stand ändern: „Nachgefragt“ speichert', async () => {
    m.get.mockResolvedValue(detail());
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    await user().click(within(await screen.findByRole('group', { name: 'Stand' })).getByRole('button', { name: 'Nachgefragt' }));
    await waitFor(() => expect(m.patch).toHaveBeenCalledWith('/api/cards/9', expect.objectContaining({ status: 'gefragt' })));
  });
  test('Fehler beim Speichern bleiben sichtbar', async () => {
    m.get.mockResolvedValue(detail());
    m.patch.mockRejectedValueOnce(new Error('Ungültiges Feld: status'));
    renderApp(<CardModal id={9} onClose={vi.fn()} />);
    await user().click(within(await screen.findByRole('group', { name: 'Stand' })).getByRole('button', { name: 'Nachgefragt' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ungültiges Feld: status');
  });
  test('Esc schließt, ungespeicherter Titel wird beim Schließen gesichert', async () => {
    m.get.mockResolvedValue(detail());
    const close = vi.fn();
    renderApp(<CardModal id={9} onClose={close} />);
    const t = await screen.findByLabelText('Titel');
    await user().type(t, '!');
    await user().click(screen.getByRole('button', { name: 'Schließen (Esc)' }));
    expect(close).toHaveBeenCalled();
    await waitFor(() => expect(m.patch).toHaveBeenCalledWith('/api/cards/9', { title: 'Saal putzen!' }));
  });
});
