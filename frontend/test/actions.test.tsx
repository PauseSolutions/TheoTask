// Ein-Tipp-Aktionen auf Karten: Erledigen, Wiedervorlage, Schritte, jeweils mit „Rückgängig“
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { api } from '../src/api.ts';
import { useActions } from '../src/actions.ts';
import { card, step } from './factory.ts';

vi.mock('../src/api.ts', () => ({ api: { patch: vi.fn(async () => ({})), get: vi.fn(), post: vi.fn(), put: vi.fn(), del: vi.fn() } }));
const patch = vi.mocked(api.patch);

// Donnerstag, 10.12.2026 (Zusammenkunft)
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-10T10:00:00')); patch.mockClear(); });
afterEach(() => vi.useRealTimers());

function setup() {
  const reload = vi.fn(async () => {});
  const toast = vi.fn();
  const { result } = renderHook(() => useActions({ reload, toast, meetingDay: 4 }));
  return { a: result.current, reload, toast };
}
const lastToast = (toast: ReturnType<typeof vi.fn>) => toast.mock.calls.at(-1)![0] as { text: string; action?: string; onAction?: () => Promise<void> };

describe('Erledigen', () => {
  test('Aufgabe: archiviert, mit Datum von heute und Stand „erledigt“; Rückgängig stellt den alten Stand her', async () => {
    const { a, toast, reload } = setup();
    await a.finish(card({ id: 5, kind: 'task', title: 'Saal putzen', status: 'gefragt' }));
    expect(patch).toHaveBeenCalledWith('/api/cards/5', { archived: true, done_on: '2026-12-10', status: 'erledigt' });
    expect(reload).toHaveBeenCalled();
    expect(lastToast(toast).text).toBe('„Saal putzen“ erledigt');
    await lastToast(toast).onAction!();
    expect(patch).toHaveBeenLastCalledWith('/api/cards/5', { archived: false, done_on: null, status: 'gefragt' });
  });
  test('Bekanntmachung: „angesagt“ am Tag der Zusammenkunft der Woche', async () => {
    const { a, toast } = setup();
    await a.finish(card({ id: 6, kind: 'ann', title: 'Kongress' }));
    expect(patch).toHaveBeenCalledWith('/api/cards/6', { archived: true, done_on: '2026-12-10' });
    expect(lastToast(toast).text).toBe('„Kongress“ als angesagt archiviert');
  });
  test('Agendapunkt: „besprochen“', async () => {
    const { a, toast } = setup();
    await a.finish(card({ id: 7, kind: 'agenda', title: 'Punkt' }));
    expect(lastToast(toast).text).toBe('„Punkt“ als besprochen archiviert');
  });
  test('Lange Titel werden in der Meldung gekürzt', async () => {
    const { a, toast } = setup();
    await a.finish(card({ id: 8, kind: 'task', title: 'x'.repeat(80) }));
    expect(lastToast(toast).text).toContain('…');
    expect(lastToast(toast).text.length).toBeLessThan(60);
  });
  test('Wieder öffnen setzt Aufgaben auf „offen“', async () => {
    const { a, toast } = setup();
    await a.reopen(card({ id: 9, kind: 'task', title: 'Alt', archived: true }));
    expect(patch).toHaveBeenCalledWith('/api/cards/9', { archived: false, done_on: null, status: 'offen' });
    expect(lastToast(toast).text).toBe('„Alt“ wieder geöffnet');
  });
});

describe('Wiedervorlage und Stand', () => {
  test('Verschieben mit Rückgängig auf das alte Datum', async () => {
    const { a, toast } = setup();
    await a.snooze(card({ id: 1, due_date: '2026-12-01' }), '2026-12-20');
    expect(patch).toHaveBeenCalledWith('/api/cards/1', { due_date: '2026-12-20' });
    expect(lastToast(toast).text).toMatch(/^Wiedervorlage: /);
    await lastToast(toast).onAction!();
    expect(patch).toHaveBeenLastCalledWith('/api/cards/1', { due_date: '2026-12-01' });
  });
  test('Datum entfernen', async () => {
    const { a, toast } = setup();
    await a.snooze(card({ id: 1, due_date: '2026-12-01' }), null);
    expect(lastToast(toast).text).toBe('Wiedervorlage entfernt');
  });
  test('Stand wechselt zwischen offen und nachgefragt', async () => {
    const { a } = setup();
    await a.cycleStatus(card({ id: 2, status: 'offen' }));
    expect(patch).toHaveBeenLastCalledWith('/api/cards/2', { status: 'gefragt' });
    await a.cycleStatus(card({ id: 2, status: 'gefragt' }));
    expect(patch).toHaveBeenLastCalledWith('/api/cards/2', { status: 'offen' });
  });
  test('Ansagedatum setzen und zurücknehmen', async () => {
    const { a, toast } = setup();
    await a.setDate(card({ id: 3, kind: 'ann', announce_date: '2026-12-13' }), 'announce_date', '2026-12-20');
    expect(patch).toHaveBeenCalledWith('/api/cards/3', { announce_date: '2026-12-20' });
    await lastToast(toast).onAction!();
    expect(patch).toHaveBeenLastCalledWith('/api/cards/3', { announce_date: '2026-12-13' });
  });
});

describe('Schritte', () => {
  const task = (n: number, done: boolean[]) => card({ id: 4, kind: 'task', title: 'Bericht', subtasks: done.map((d, i) => step({ id: 10 + i, title: `Schritt ${i + 1}`, done: d })) });
  test('Erledigt den ersten offenen Schritt und sagt, wie es weitergeht', async () => {
    const { a, toast, reload } = setup();
    await a.finishStep(task(1, [true, false, false]));
    expect(vi.mocked(api.patch)).toHaveBeenCalledWith('/api/subtasks/11', { done: true });
    expect(reload).toHaveBeenCalled();
    expect(lastToast(toast).text).toBe('Schritt „Schritt 2“ erledigt, weiter mit „Schritt 3“');
    await lastToast(toast).onAction!();
    expect(patch).toHaveBeenLastCalledWith('/api/subtasks/11', { done: false });
  });
  test('Der letzte Schritt schließt die Aufgabe ab', async () => {
    const { a, toast } = setup();
    await a.finishStep(task(1, [true, false]));
    expect(lastToast(toast).text).toContain('Letzter Schritt');
  });
  test('Ohne offene Schritte wird die Aufgabe selbst erledigt', async () => {
    const { a } = setup();
    await a.finishStep(task(1, [true, true]));
    expect(patch).toHaveBeenCalledWith('/api/cards/4', expect.objectContaining({ archived: true, status: 'erledigt' }));
  });
});
