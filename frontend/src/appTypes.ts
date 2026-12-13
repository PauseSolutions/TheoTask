// Typen der Oberfläche: was jede Seite über useApp() bekommt
import type { Bootstrap, Card, CardKind, EmailTemplate, FollowupTemplate, Person, Project, Rubric, User } from '../../shared/types.ts';
import type { Actions } from './actions.ts';

// Alle Seiten der App (Teil der Adresse: /#/aufgaben)
export type ViewKey =
  | 'heute' | 'aufgaben' | 'ann' | 'agenda' | 'themen' | 'infos' | 'archiv' | 'personen'
  | 'projekte' | 'projekt' | 'projekttermine' | 'kalender' | 'vorlage' | 'sicherung' | 'konto';

// Die Daten, die vom Server geladen werden
export interface AppData {
  people: Person[];
  projects: Project[];
  rubrics: Rubric[];
  template: EmailTemplate | null;
  meeting_day: number;
  followup: FollowupTemplate | null;
  congregation: string;
  cards: Card[];
}
export type { Bootstrap };

export interface ToastItem { text: string; action?: string; onAction?: () => void | Promise<void> }
// Vorbelegung beim Neu-Erfassen, z. B. aus dem Kalender oder aus einem Projekt
export interface NewPreset { project_id?: number; event_date?: string; person_ids?: number[] }
export type NewType = CardKind;
// Filter, den eine andere Seite der Aufgabenliste mitgibt (Projekt oder „ohne Datum“)
export interface TaskFilterState { project?: number | null; noDate?: boolean }

export interface AppCtx extends AppData {
  user: User;
  me: Person | null;
  setMe: (personId: number | null) => Promise<void>;
  openFollowUp: (personId: number, candidates?: number[]) => void;
  reload: () => Promise<void>;
  view: ViewKey;
  viewParam: number | null;
  setView: (k: ViewKey, param?: number | null) => void;
  toast: (t: ToastItem) => void;
  actions: Actions;
  taskFilter: TaskFilterState | null;
  setTaskFilter: (f: TaskFilterState | null) => void;
  discreet: boolean;
  setDiscreet: (v: boolean) => void;
  openCard: (id: number | null) => void;
  openNew: (type?: NewType, preset?: NewPreset | null) => void;
  openSearch: () => void;
  logout: () => Promise<void>;
}
