import { pool } from './db.js';
import { isId, CARD_FIELDS } from './validate.js';

export function pickFields(body, only) {
  const out = {};
  for (const [k, check] of Object.entries(CARD_FIELDS)) {
    if (only && !only.includes(k)) continue;
    if (!(k in (body || {}))) continue;
    const v = check(body[k]);
    if (v === undefined) throw Object.assign(new Error(`Ungültiges Feld: ${k}`), { status: 400 });
    out[k] = v;
  }
  return out;
}
export const idList = (v) => {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 200 || !v.every(isId)) throw Object.assign(new Error('Ungültige Liste.'), { status: 400 });
  return [...new Set(v)];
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

export async function cardById(id_, client = pool) {
  const r = await client.query(`${CARD_SELECT} WHERE c.id=$1`, [id_]);
  return r.rows[0] || null;
}

export async function setLinks(client, cardId, table, col, ids) {
  await client.query(`DELETE FROM ${table} WHERE card_id=$1`, [cardId]);
  if (ids.length) await client.query(`INSERT INTO ${table}(card_id, ${col}) SELECT $1, unnest($2::int[])`, [cardId, ids]);
}

export async function addHistory(client, cardId, msg) {
  await client.query("INSERT INTO comments(card_id, kind, text) VALUES ($1,'history',$2)", [cardId, msg]);
}
export const deDate = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }) : 'keine');
