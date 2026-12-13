// Ein-Tipp-Aktionen auf Karten, jeweils mit "Rückgängig" in der Meldung unten.
import { api } from './api.ts';
import { today, meetingOfWeek, fmt } from './util.ts';
import type { Card } from '../../shared/types.ts';
import type { ToastItem } from './appTypes.ts';

const short = (t: string) => (t.length > 40 ? `${t.slice(0, 38)}…` : t);

export type Actions = ReturnType<typeof useActions>;

export function useActions({ reload, toast, meetingDay }: { reload: () => Promise<void>; toast: (t: ToastItem) => void; meetingDay: number }) {
  const patch = async (id: number, body: Record<string, unknown>) => { await api.patch(`/api/cards/${id}`, body); await reload(); };

  // Erledigt / angesagt / besprochen
  async function finish(c: Card): Promise<void> {
    const body: Record<string, unknown> = { archived: true, done_on: c.kind === 'ann' ? meetingOfWeek(meetingDay) : today() };
    if (c.kind === 'task') body.status = 'erledigt';
    const back = { archived: false, done_on: c.done_on ?? null, ...(c.kind === 'task' ? { status: c.status } : {}) };
    await patch(c.id, body);
    const word = ({ task: 'erledigt', ann: 'als angesagt archiviert', agenda: 'als besprochen archiviert' } as Record<string, string>)[c.kind];
    toast({ text: `„${short(c.title)}“ ${word}`, action: 'Rückgängig', onAction: () => patch(c.id, back) });
  }

  async function reopen(c: Card): Promise<void> {
    await patch(c.id, { archived: false, done_on: null, ...(c.kind === 'task' ? { status: 'offen' } : {}) });
    toast({ text: `„${short(c.title)}“ wieder geöffnet` });
  }

  // Wiedervorlage setzen oder verschieben
  async function snooze(c: Card, date: string | null): Promise<void> {
    const before = c.due_date;
    await patch(c.id, { due_date: date });
    toast({ text: date ? `Wiedervorlage: ${fmt(date)}` : 'Wiedervorlage entfernt', action: 'Rückgängig', onAction: () => patch(c.id, { due_date: before }) });
  }

  // Stand per Tipp umschalten: Offen ↔ Nachgefragt (Done geht über den Haken)
  async function cycleStatus(c: Card): Promise<void> {
    const order = ['offen', 'gefragt'];
    const next = order[(order.indexOf(c.status) + 1) % order.length];
    await patch(c.id, { status: next });
  }

  // Ansagedatum der Bekanntmachung
  async function setDate(c: Card, field: 'announce_date' | 'due_date' | 'mail_by', date: string | null): Promise<void> {
    const before = c[field];
    await patch(c.id, { [field]: date });
    toast({ text: date ? `${fmt(date)} gesetzt` : 'Datum entfernt', action: 'Rückgängig', onAction: () => patch(c.id, { [field]: before }) });
  }

  // Schritt einer Aufgabe erledigen: der nächste Schritt ist danach dran
  async function finishStep(c: Card): Promise<void> {
    const step = (c.subtasks || []).find((s) => !s.done);
    if (!step) return finish(c);
    await api.patch(`/api/subtasks/${step.id}`, { done: true });
    await reload();
    const next = (c.subtasks || []).filter((s) => !s.done)[1];
    toast({
      text: next ? `Schritt „${short(step.title)}“ erledigt, weiter mit „${short(next.title)}“` : `Letzter Schritt „${short(step.title)}“ erledigt, Aufgabe abgeschlossen`,
      action: 'Rückgängig', onAction: async () => { await api.patch(`/api/subtasks/${step.id}`, { done: false }); await reload(); },
    });
  }

  return { finish, finishStep, reopen, snooze, cycleStatus, setDate, patch };
}
