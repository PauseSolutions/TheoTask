// Fertige Beispieldaten für Tests: eine vollständige Karte, Person oder ein Projekt, nur die genannten Felder weichen ab
import type { Card, Person, Project, Subtask } from '../../shared/types.ts';

export const card = (o: Partial<Card> = {}): Card => ({
  id: 1, kind: 'task', title: 'Karte', note: '', status: 'offen', due_date: null, announce_date: null, event_date: null, event_end: null,
  mail_by: null, channel: 'Ansage', ref: '', url: '', rubric_id: null, confidential: false, project_id: null, archived: false, done_on: null,
  converted: false, created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z', person_ids: [], attachment_count: 0,
  files: [], comment_count: 0, subtasks: [], ...o,
});
export const person = (o: Partial<Person> = {}): Person => ({ id: 1, name: 'Person', role: 'Ältester', archived: false, ...o });
export const project = (o: Partial<Project> = {}): Project => ({ id: 1, name: 'Projekt', start_date: null, end_date: null, archived: false, icon: 'briefcase', ...o });
export const step = (o: Partial<Subtask> = {}): Subtask => ({ id: 1, title: 'Schritt', done: false, done_on: null, person_ids: [], ...o });
