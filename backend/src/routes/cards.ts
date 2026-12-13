import type { Express } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pool, q } from '../db.ts';
import { KINDS, eventError } from '../validate.ts';
import { UPLOAD_DIR } from '../config.ts';
import { wrap, bad } from '../http.ts';
import { pickFields, idList, CARD_SELECT, cardById, setLinks, addHistory, deDate } from '../cardsLib.ts';

export default function cardRoutes(app: Express): void {
  app.get('/api/cards', wrap(async (req, res) => {
    res.json(await q(`${CARD_SELECT} ORDER BY c.id`));
  }));

  app.get('/api/cards/:id', wrap(async (req, res) => {
    const card = await cardById(Number(req.params.id));
    if (!card) return res.status(404).json({ error: 'Nicht gefunden.' });
    const [comments, attachments] = await Promise.all([
      q('SELECT id, kind, text, created_at FROM comments WHERE card_id=$1 ORDER BY created_at DESC, id DESC', [card.id]),
      q('SELECT id, filename, mime, size, created_at FROM attachments WHERE card_id=$1 ORDER BY id', [card.id]),
    ]);
    res.json({ ...card, comments, attachments });
  }));

  app.post('/api/cards', wrap(async (req, res) => {
    const kind = req.body?.kind;
    if (!KINDS.includes(kind)) return bad(res);
    const f = pickFields(req.body);
    if (!f.title) return bad(res, 'Titel fehlt.');
    if (kind === 'event') { const e = eventError(f.event_date, f.event_end); if (e) return bad(res, e); }
    else { delete f.event_date; delete f.event_end; }
    const personIds = idList(req.body.person_ids) || [];
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const cols = ['kind', ...Object.keys(f)];
      const vals = [kind, ...Object.values(f)];
      const r = await client.query(
        `INSERT INTO cards(${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`,
        vals
      );
      const cid = r.rows[0].id;
      await setLinks(client, cid, 'card_people', 'person_id', personIds);
      if (kind === 'task') await addHistory(client, cid, 'Angelegt');
      await client.query('COMMIT');
      res.status(201).json(await cardById(cid));
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }));

  app.patch('/api/cards/:id', wrap(async (req, res) => {
    const cid = Number(req.params.id);
    const f = pickFields(req.body);
    const personIds = idList(req.body?.person_ids);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const before = (await client.query('SELECT * FROM cards WHERE id=$1 FOR UPDATE', [cid])).rows[0];
      if (!before) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Nicht gefunden.' }); }
      if (before.kind === 'event') {
        const e = eventError('event_date' in f ? f.event_date : before.event_date, 'event_end' in f ? f.event_end : before.event_end);
        if (e) { await client.query('ROLLBACK'); return bad(res, e); }
      } else { delete f.event_date; delete f.event_end; }
      const keys = Object.keys(f);
      if (keys.length) {
        await client.query(
          `UPDATE cards SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')}, updated_at=now() WHERE id=$1`,
          [cid, ...Object.values(f)]
        );
      }
      if (personIds) await setLinks(client, cid, 'card_people', 'person_id', personIds);
      if (before.kind === 'task') {
        if (f.status && f.status !== before.status) await addHistory(client, cid, `Stand: ${f.status[0]?.toUpperCase()}${f.status.slice(1)}`);
        if ('due_date' in f && f.due_date !== before.due_date) await addHistory(client, cid, `Wiedervorlage: ${deDate(f.due_date)}`);
        if ('archived' in f && f.archived !== before.archived) await addHistory(client, cid, f.archived ? 'Archiviert' : 'Wieder geöffnet');
      }
      await client.query('COMMIT');
      res.json(await cardById(cid));
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }));

  // Mehrere Karten auf einmal archivieren oder zurückholen (z. B. nach dem Kopieren der E-Mail)
  app.post('/api/cards/bulk', wrap(async (req, res) => {
    const ids = idList(req.body?.ids);
    if (!ids || !ids.length) return bad(res);
    const f = pickFields(req.body?.patch, ['archived', 'done_on']);
    const keys = Object.keys(f);
    if (!keys.length) return bad(res);
    await q(
      `UPDATE cards SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')}, updated_at=now() WHERE id = ANY($1::int[])`,
      [ids, ...Object.values(f)]
    );
    res.json({ ok: true });
  }));

  // Agendapunkt wird zur Aufgabe
  app.post('/api/cards/:id/convert', wrap(async (req, res) => {
    const cid = Number(req.params.id);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const src = (await client.query("SELECT * FROM cards WHERE id=$1 AND kind='agenda' FOR UPDATE", [cid])).rows[0];
      if (!src) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Nicht gefunden.' }); }
      if (src.converted) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Bereits angelegt.' }); }
      const r = await client.query("INSERT INTO cards(kind, title, note) VALUES ('task', $1, $2) RETURNING id", [src.title, src.note]);
      await client.query('INSERT INTO card_people(card_id, person_id) SELECT $1, person_id FROM card_people WHERE card_id=$2', [r.rows[0].id, cid]);
      await addHistory(client, r.rows[0].id, 'Aus Ältestenbesprechung übernommen');
      await client.query('UPDATE cards SET converted=true, updated_at=now() WHERE id=$1', [cid]);
      await client.query('COMMIT');
      res.status(201).json(await cardById(r.rows[0].id));
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }));

  app.delete('/api/cards/:id', wrap(async (req, res) => {
    const cid = Number(req.params.id);
    const files = await q('SELECT stored_name FROM attachments WHERE card_id=$1', [cid]);
    await q('DELETE FROM cards WHERE id=$1', [cid]);
    for (const f of files) fs.promises.unlink(path.join(UPLOAD_DIR, f.stored_name)).catch(() => {});
    res.json({ ok: true });
  }));
  app.post('/api/cards/:id/comments', wrap(async (req, res) => {
    const t = req.body?.text;
    if (typeof t !== 'string' || !t.trim() || t.length > 5000) return bad(res);
    const r = await q("INSERT INTO comments(card_id, kind, text) VALUES ($1,'comment',$2) RETURNING id, kind, text, created_at", [Number(req.params.id), t.trim()]);
    res.status(201).json(r[0]);
  }));
  app.delete('/api/comments/:id', wrap(async (req, res) => {
    await q('DELETE FROM comments WHERE id=$1', [Number(req.params.id)]);
    res.json({ ok: true });
  }));
}
