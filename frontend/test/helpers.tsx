// Hilfen für Bausteintests: ein App-Zustand mit Beispieldaten und Spionen, in dem ein Baustein gezeigt wird
import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import { Ctx } from '../src/ctx.tsx';
import type { AppCtx } from '../src/appTypes.ts';
import { person, project } from './factory.ts';

export type Spies = { [K in keyof AppCtx]: AppCtx[K] extends (...a: never[]) => unknown ? Mock<AppCtx[K]> : AppCtx[K] };

// Ein vollständiger App-Zustand; einzelne Teile lassen sich überschreiben. Funktionen sind Spione.
export function makeCtx(over: Partial<AppCtx> = {}): AppCtx {
  const actions = {
    finish: vi.fn(async () => {}), finishStep: vi.fn(async () => {}), reopen: vi.fn(async () => {}), snooze: vi.fn(async () => {}),
    cycleStatus: vi.fn(async () => {}), setDate: vi.fn(async () => {}), patch: vi.fn(async () => {}),
  };
  return {
    people: [person({ id: 1, name: 'Felix', role: 'Ältester' }), person({ id: 2, name: 'Max', role: 'DAG' }), person({ id: 3, name: 'Uwe', role: 'Verkündiger' })],
    projects: [project({ id: 1, name: 'Kreiskongress' })],
    rubrics: [], template: null, meeting_day: 4, followup: null, congregation: 'Musterstadt-Nord', cards: [],
    user: { id: 1, username: 'tester', person_id: 1 },
    me: person({ id: 1, name: 'Felix', role: 'Ältester' }),
    setMe: vi.fn(async () => {}), openFollowUp: vi.fn(), reload: vi.fn(async () => {}),
    view: 'heute', viewParam: null, setView: vi.fn(), toast: vi.fn(), actions,
    taskFilter: null, setTaskFilter: vi.fn(), discreet: false, setDiscreet: vi.fn(),
    openCard: vi.fn(), openNew: vi.fn(), openSearch: vi.fn(), logout: vi.fn(async () => {}),
    ...over,
  };
}

export function renderApp(ui: ReactElement, over: Partial<AppCtx> = {}) {
  const ctx = makeCtx(over);
  const result = render(<Ctx.Provider value={ctx}>{ui}</Ctx.Provider>);
  return { ctx, ...result };
}
