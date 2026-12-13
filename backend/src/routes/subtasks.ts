import type { Express } from 'express';
import type { PoolClient } from 'pg';
import { pool, q } from '../db.ts';
import { wrap, bad } from '../http.ts';
import { idList, cardById, addHistory } from '../cardsLib.ts';

export default function subtaskRoutes(app: Express): void {
  const stepTitle = (v: unknown) => (typeof v === 'string' && v.trim() && v.trim().length <= 500 ? v.trim() : undefined);
  async function namesOf(client: PoolClient, ids: number[]): Promise<string> {
    if (!ids.length) return '';
    return (await client.query<{ name: string }>('SELECT name FROM people WHERE id = ANY($1::int[]) ORDER BY name', [ids])).rows.map((r) => r.name).join(', ');
  }
  app.post('/api/cards/:id/subtasks', wrap(async (req, res) => {
    const cid = Number(req.params.id);
    const title = stepTitle(req.body?.title);
    const personIds = idList(req.body?.person_ids) || [];
    if (!title) return bad(res, 'Titel fehlt.');
    const card = (await q('SELECT id, kind FROM cards WHERE id=$1', [cid]))[0];
    if (!card || card.kind !== 'task') return res.status(404).json({ error: 'Aufgabe nicht gefunden.' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const pos = (await client.query('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM subtasks WHERE card_id=$1', [cid])).rows[0].p;
      const sid = (await client.query('INSERT INTO subtasks(card_id, position, title) VALUES ($1,$2,$3) RETURNING id', [cid, pos, title])).rows[0].id;
      if (personIds.length) await client.query('INSERT INTO subtask_people(subtask_id, person_id) SELECT $1, unnest($2::int[])', [sid, personIds]);
      await addHistory(client, cid, `Schritt „${title}“ hinzugefügt${personIds.length ? ` (${await namesOf(client, personIds)})` : ''}`);
      await client.query('UPDATE cards SET updated_at=now() WHERE id=$1', [cid]);
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    res.status(201).json(await cardById(cid));
  }));

  app.patch('/api/subtasks/:id', wrap(async (req, res) => {
    const sid = Number(req.params.id);
    const step = (await q('SELECT * FROM subtasks WHERE id=$1', [sid]))[0];
    if (!step) return res.status(404).json({ error: 'Schritt nicht gefunden.' });
    const b = req.body || {};
    const title = b.title === undefined ? undefined : stepTitle(b.title);
    const personIds = idList(b.person_ids);
    if (b.title !== undefined && !title) return bad(res);
    if (b.done !== undefined && typeof b.done !== 'boolean') return bad(res);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (title !== undefined) await client.query('UPDATE subtasks SET title=$2 WHERE id=$1', [sid, title]);
      if (personIds) {
        await client.query('DELETE FROM subtask_people WHERE subtask_id=$1', [sid]);
        if (personIds.length) await client.query('INSERT INTO subtask_people(subtask_id, person_id) SELECT $1, unnest($2::int[])', [sid, personIds]);
      }
      if (b.done === true && !step.done) {
        const open = (await client.query('SELECT count(*)::int AS n FROM subtasks WHERE card_id=$1 AND position < $2 AND NOT done', [step.card_id, step.position])).rows[0].n;
        if (open > 0) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Erst die vorherigen Schritte erledigen.' }); }
        await client.query('UPDATE subtasks SET done=true, done_on=CURRENT_DATE WHERE id=$1', [sid]);
        const who = (await client.query('SELECT person_id FROM subtask_people WHERE subtask_id=$1', [sid])).rows.map((r) => r.person_id);
        await addHistory(client, step.card_id, `Schritt „${title ?? step.title}“ erledigt${who.length ? ` (${await namesOf(client, who)})` : ''}`);
        // War das der letzte Schritt, ist die Aufgabe damit erledigt
        const left = (await client.query('SELECT count(*)::int AS n FROM subtasks WHERE card_id=$1 AND NOT done', [step.card_id])).rows[0].n;
        if (left === 0) {
          const done = await client.query("UPDATE cards SET archived=true, status='erledigt', done_on=CURRENT_DATE WHERE id=$1 AND NOT archived", [step.card_id]);
          if (done.rowCount) await addHistory(client, step.card_id, 'Alle Schritte erledigt, Aufgabe abgeschlossen');
        }
      } else if (b.done === false && step.done) {
        // Wieder öffnen betrifft auch alle späteren Schritte, sonst wäre die Reihenfolge gebrochen
        await client.query('UPDATE subtasks SET done=false, done_on=NULL WHERE card_id=$1 AND position >= $2', [step.card_id, step.position]);
        await addHistory(client, step.card_id, `Schritt „${title ?? step.title}“ wieder geöffnet`);
        // War die Aufgabe durch die Schritte abgeschlossen, ist sie damit wieder offen
        const back = await client.query("UPDATE cards SET archived=false, status='offen', done_on=NULL WHERE id=$1 AND archived AND kind='task'", [step.card_id]);
        if (back.rowCount) await addHistory(client, step.card_id, 'Aufgabe wieder geöffnet');
      }
      await client.query('UPDATE cards SET updated_at=now() WHERE id=$1', [step.card_id]);
      await client.query('COMMIT');
    } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
    res.json(await cardById(step.card_id));
  }));

  app.delete('/api/subtasks/:id', wrap(async (req, res) => {
    const step = (await q('DELETE FROM subtasks WHERE id=$1 RETURNING card_id, title', [Number(req.params.id)]))[0];
    if (!step) return res.status(404).json({ error: 'Schritt nicht gefunden.' });
    await q("INSERT INTO comments(card_id, kind, text) VALUES ($1,'history',$2)", [step.card_id, `Schritt „${step.title}“ entfernt`]);
    res.json(await cardById(step.card_id));
  }));

  app.put('/api/cards/:id/subtasks/order', wrap(async (req, res) => {
    const cid = Number(req.params.id);
    const ids = idList(req.body?.ids);
    if (!ids) return bad(res);
    const rows = await q('SELECT id, done FROM subtasks WHERE card_id=$1 ORDER BY position, id', [cid]);
    if (rows.length !== ids.length || !rows.every((r) => ids.includes(r.id))) return bad(res);
    const doneSet = new Set(rows.filter((r) => r.done).map((r) => r.id));
    const firstOpen = ids.findIndex((i) => !doneSet.has(i));
    if (firstOpen !== -1 && ids.slice(firstOpen).some((i) => doneSet.has(i))) return bad(res, 'Erledigte Schritte bleiben vorn.');
    await q('UPDATE subtasks s SET position = v.pos FROM (SELECT unnest($1::int[]) AS id, generate_subscripts($1::int[], 1) AS pos) v WHERE s.id = v.id AND s.card_id=$2', [ids, cid]);
    res.json(await cardById(cid));
  }));
}
