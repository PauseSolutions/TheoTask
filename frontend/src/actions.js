// Ein-Tipp-Aktionen auf Karten, jeweils mit "Rückgängig" in der Meldung unten.
import { api } from './api.js';
import { today, meetingOfWeek, fmt } from './util.js';

const short = (t) => (t.length > 40 ? `${t.slice(0, 38)}…` : t);

export function useActions({ reload, toast, meetingDay }) {
  const patch = async (id, body) => { await api.patch(`/api/cards/${id}`, body); await reload(); };

  // Erledigt / angesagt / besprochen
  async function finish(c) {
    const body = { archived: true, done_on: c.kind === 'ann' ? meetingOfWeek(meetingDay) : today() };
    if (c.kind === 'task') body.status = 'erledigt';
    const back = { archived: false, done_on: c.done_on ?? null, ...(c.kind === 'task' ? { status: c.status } : {}) };
    await patch(c.id, body);
    const word = { task: 'erledigt', ann: 'als angesagt archiviert', agenda: 'als besprochen archiviert' }[c.kind];
    toast({ text: `„${short(c.title)}“ ${word}`, action: 'Rückgängig', onAction: () => patch(c.id, back) });
  }

  async function reopen(c) {
    await patch(c.id, { archived: false, done_on: null, ...(c.kind === 'task' ? { status: 'offen' } : {}) });
    toast({ text: `„${short(c.title)}“ wieder geöffnet` });
  }

  // Wiedervorlage setzen oder verschieben
  async function snooze(c, date) {
    const before = c.due_date;
    await patch(c.id, { due_date: date });
    toast({ text: date ? `Wiedervorlage: ${fmt(date)}` : 'Wiedervorlage entfernt', action: 'Rückgängig', onAction: () => patch(c.id, { due_date: before }) });
  }

  // Stand per Tipp umschalten: Offen ↔ Nachgefragt (Done geht über den Haken)
  async function cycleStatus(c) {
    const order = ['offen', 'gefragt'];
    const next = order[(order.indexOf(c.status) + 1) % order.length];
    await patch(c.id, { status: next });
  }

  // Ansagedatum der Bekanntmachung
  async function setDate(c, field, date) {
    const before = c[field];
    await patch(c.id, { [field]: date });
    toast({ text: date ? `${fmt(date)} gesetzt` : 'Datum entfernt', action: 'Rückgängig', onAction: () => patch(c.id, { [field]: before }) });
  }

  // Schritt einer Aufgabe erledigen: der nächste Schritt ist danach dran
  async function finishStep(c) {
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
