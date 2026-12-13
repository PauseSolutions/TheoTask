import type { Pool, PoolClient } from 'pg';
import { pool } from './db.ts';
import { isId, CARD_FIELDS, type CardField, type CardInput } from './validate.ts';
import type { Card } from '../../shared/types.ts';

// Ein Fehler, den die Fehlerbehandlung als 400 (ungültige Eingabe) beantwortet
export const badInput = (msg: string) => Object.assign(new Error(msg), { status: 400 });

// Prüft die Felder einer Karte aus dem Anfrage-Text; nur die gesendeten und erlaubten (only) kommen durch, Ungültiges wirft 400
export function pickFields(body: unknown, only?: CardField[]): CardInput {
  const src = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, check] of Object.entries(CARD_FIELDS) as [CardField, (v: unknown) => unknown][]) {
    if (only && !only.includes(k)) continue;
    if (!(k in src)) continue;
    const v = check(src[k]);
    if (v === undefined) throw badInput(`Ungültiges Feld: ${k}`);
    out[k] = v;
  }
  return out as CardInput;
}
export const idList = (v: unknown): number[] | undefined => {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 200 || !v.every(isId)) throw badInput('Ungültige Liste.');
  return [...new Set<number>(v)];
};

export const CARD_SELECT = `
  SELECT c.*,
    COALESCE((SELECT json_agg(person_id ORDER BY person_id) FROM card_people WHERE card_id=c.id), '[]'::json) AS person_ids,
    (SELECT count(*)::int FROM attachments a WHERE a.card_id=c.id) AS attachment_count,
    COALESCE((SELECT json_agg(json_build_object('id', a.id, 'filename', a.filename, 'mime', a.mime, 'size', a.size) ORDER BY a.id) FROM attachments a WHERE a.card_id=c.id), '[]'::json) AS files,
    (SELECT count(*)::int FROM comments m WHERE m.card_id=c.id AND m.kind='comment') AS comment_count,
    COALESCE((SELECT json_agg(json_build_object('id', s.id, 'title', s.title, 'done', s.done, 'done_on', s.done_on,
      'person_ids', COALESCE((SELECT json_agg(sp.person_id ORDER BY sp.person_id) FROM subtask_people sp WHERE sp.subtask_id=s.id), '[]'::json)) ORDER BY s.position, s.id)
      FROM subtasks s WHERE s.card_id=c.id), '[]'::json) AS subtasks
  FROM cards c`;

export async function cardById(id_: number, client: Pool | PoolClient = pool): Promise<Card | null> {
  const r = await client.query<Card>(`${CARD_SELECT} WHERE c.id=$1`, [id_]);
  return r.rows[0] || null;
}

export async function setLinks(client: PoolClient, cardId: number, table: 'card_people' | 'card_tags', col: 'person_id' | 'tag_id', ids: number[]): Promise<void> {
  await client.query(`DELETE FROM ${table} WHERE card_id=$1`, [cardId]);
  if (ids.length) await client.query(`INSERT INTO ${table}(card_id, ${col}) SELECT $1, unnest($2::int[])`, [cardId, ids]);
}

export async function addHistory(client: PoolClient, cardId: number, msg: string): Promise<void> {
  await client.query("INSERT INTO comments(card_id, kind, text) VALUES ($1,'history',$2)", [cardId, msg]);
}
export const deDate = (d: string | null | undefined): string => (d ? new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }) : 'keine');
