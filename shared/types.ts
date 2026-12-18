// Gemeinsame Typen für Server und Oberfläche: so, wie die Schnittstelle sie liefert.
// Daten kommen als Text im Format JJJJ-MM-TT (ISO-Datum), Zeitpunkte als ISO-Text.

export type CardKind = 'task' | 'ann' | 'agenda' | 'article' | 'info' | 'event';
export type Role = 'Ältester' | 'DAG' | 'Verkündiger';
export type TaskStatus = 'offen' | 'gefragt' | 'erledigt';
export type IsoDate = string;
export type IsoTime = string;

export interface Person { id: number; name: string; role: Role; archived: boolean }
export interface Project { id: number; name: string; start_date: IsoDate | null; end_date: IsoDate | null; archived: boolean; icon: string }
export interface Rubric { id: number; name: string; icon: string; tone: number; position: number }

export interface Subtask { id: number; title: string; done: boolean; done_on: IsoDate | null; person_ids: number[] }
export interface AttachmentInfo { id: number; filename: string; mime: string; size: number }
export interface Attachment extends AttachmentInfo { created_at: IsoTime }
export interface Comment { id: number; kind: 'comment' | 'history'; text: string; created_at: IsoTime }

// Eine Karte, wie die Liste sie liefert (GET /api/cards)
export interface Card {
  id: number;
  kind: CardKind;
  title: string;
  note: string;
  status: TaskStatus;
  due_date: IsoDate | null;
  announce_date: IsoDate | null;
  event_date: IsoDate | null;
  event_end: IsoDate | null;
  mail_by: IsoDate | null;
  channel: string;
  ref: string;
  url: string;
  rubric_id: number | null;
  confidential: boolean;
  project_id: number | null;
  archived: boolean;
  done_on: IsoDate | null;
  converted: boolean;
  created_at: IsoTime;
  updated_at: IsoTime;
  person_ids: number[];
  attachment_count: number;
  files: AttachmentInfo[];
  comment_count: number;
  subtasks: Subtask[];
}
// Eine einzelne Karte mit Kommentaren und Anhängen (GET /api/cards/:id)
export interface CardDetail extends Card { comments: Comment[]; attachments: Attachment[] }

export interface User { id: number; username: string; person_id: number | null }
export interface EmailTemplate { head: string; item: string; foot: string }
export interface FollowupTemplate { subject: string; one: string; many: string }
export interface Bootstrap {
  user: User;
  people: Person[];
  projects: Project[];
  rubrics: Rubric[];
  template: EmailTemplate;
  meeting_day: number;
  followup: FollowupTemplate;
  congregation: string;
}
export interface AuthStatus { hasUsers: boolean; user: User | null; congregation: string }
export interface BackupFileInfo { name: string; size: number; created: IsoTime; kind: 'auto' | 'vor-import' }
export interface BackupStatus { files: BackupFileInfo[]; keep: number; last_export: IsoTime | null; counts: { cards: number; people: number; projects: number; attachments: number } }
