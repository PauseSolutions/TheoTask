import type { Express } from 'express';
import { q } from '../db.ts';
import { isDate, bool } from '../validate.ts';
import { wrap, bad, notFound, cleanName, icon } from '../http.ts';

export default function projectRoutes(app: Express): void {
  const endDate = (v: unknown) => (v === null || v === undefined ? null : isDate(v) ? v : undefined);
  app.post('/api/projects', wrap(async (req, res) => {
    const name = cleanName(req.body?.name);
    const end = endDate(req.body?.end_date);
    const start = endDate(req.body?.start_date);
    if (!name || end === undefined || start === undefined || (start && end && end < start)) return bad(res);
    res.status(201).json((await q('INSERT INTO projects(name, start_date, end_date) VALUES ($1,$2,$3) RETURNING id, name, start_date, end_date, archived, icon', [name, start, end]))[0]);
  }));
  app.patch('/api/projects/:id', wrap(async (req, res) => {
    const b = req.body || {};
    const sets: string[] = [], vals: unknown[] = [Number(req.params.id)];
    if ('name' in b) { const v = cleanName(b.name); if (!v) return bad(res); vals.push(v); sets.push(`name=$${vals.length}`); }
    if ('end_date' in b) { const v = endDate(b.end_date); if (v === undefined) return bad(res); vals.push(v); sets.push(`end_date=$${vals.length}`); }
    if ('start_date' in b) { const v = endDate(b.start_date); if (v === undefined) return bad(res); vals.push(v); sets.push(`start_date=$${vals.length}`); }
    if ('start_date' in b || 'end_date' in b) {
      // Das Ende liegt nie vor dem Beginn (gilt auch, wenn nur eines von beiden geändert wird)
      const cur = (await q('SELECT start_date::text AS s, end_date::text AS e FROM projects WHERE id=$1', [vals[0]]))[0];
      if (!cur) return res.status(404).json({ error: 'Nicht gefunden.' });
      const s2 = 'start_date' in b ? b.start_date : cur.s; const e2 = 'end_date' in b ? b.end_date : cur.e;
      if (s2 && e2 && e2 < s2) return res.status(400).json({ error: 'Das Ende liegt vor dem Beginn.' });
    }
    if ('archived' in b) { const v = bool(b.archived); if (v === undefined) return bad(res); vals.push(v); sets.push(`archived=$${vals.length}`); }
    if ('icon' in b) { const v = icon(b.icon); if (v === undefined) return bad(res); vals.push(v); sets.push(`icon=$${vals.length}`); }
    if (!sets.length) return bad(res);
    const r = await q(`UPDATE projects SET ${sets.join(',')} WHERE id=$1 RETURNING id, name, start_date, end_date, archived, icon`, vals);
    if (r[0]) res.json(r[0]); else notFound(res);
  }));

  // Löschen: die Aufgaben bleiben erhalten und stehen danach ohne Projekt
  app.delete('/api/projects/:id', wrap(async (req, res) => {
    await q('DELETE FROM projects WHERE id=$1', [Number(req.params.id)]);
    res.json({ ok: true });
  }));
}
