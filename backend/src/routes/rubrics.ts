import type { Express } from 'express';
import { q } from '../db.ts';
import { wrap, bad, notFound, cleanName, icon } from '../http.ts';
import { idList } from '../cardsLib.ts';

export default function rubricRoutes(app: Express): void {
  const tone = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 5 ? v : undefined);
  app.post('/api/rubrics', wrap(async (req, res) => {
    const name = cleanName(req.body?.name);
    const ic = req.body?.icon === undefined ? 'folder' : icon(req.body.icon);
    const tn = req.body?.tone === undefined ? 0 : tone(req.body.tone);
    if (!name || name.length > 40 || ic === undefined || tn === undefined) return bad(res);
    const r = await q(
      'INSERT INTO rubrics(name, icon, tone, position) VALUES ($1,$2,$3, COALESCE((SELECT MAX(position) + 1 FROM rubrics), 1)) RETURNING id, name, icon, tone, position',
      [name, ic, tn]
    );
    res.status(201).json(r[0]);
  }));
  app.patch('/api/rubrics/:id', wrap(async (req, res) => {
    const b = req.body || {};
    const sets: string[] = [], vals: unknown[] = [Number(req.params.id)];
    if ('name' in b) { const v = cleanName(b.name); if (!v || v.length > 40) return bad(res); vals.push(v); sets.push(`name=$${vals.length}`); }
    if ('icon' in b) { const v = icon(b.icon); if (v === undefined) return bad(res); vals.push(v); sets.push(`icon=$${vals.length}`); }
    if ('tone' in b) { const v = tone(b.tone); if (v === undefined) return bad(res); vals.push(v); sets.push(`tone=$${vals.length}`); }
    if (!sets.length) return bad(res);
    const r = await q(`UPDATE rubrics SET ${sets.join(',')} WHERE id=$1 RETURNING id, name, icon, tone, position`, vals);
    if (r[0]) res.json(r[0]); else notFound(res);
  }));
  // Reihenfolge: komplette Liste der IDs in der neuen Reihenfolge
  app.put('/api/rubrics/order', wrap(async (req, res) => {
    const ids = idList(req.body?.ids);
    if (!ids) return bad(res);
    await q('UPDATE rubrics r SET position = o.pos FROM (SELECT id, ord AS pos FROM unnest($1::int[]) WITH ORDINALITY AS t(id, ord)) o WHERE r.id = o.id', [ids]);
    res.json({ ok: true });
  }));
  // Löschen: die Infos bleiben erhalten und stehen danach "ohne Rubrik"
  app.delete('/api/rubrics/:id', wrap(async (req, res) => {
    await q('DELETE FROM rubrics WHERE id=$1', [Number(req.params.id)]);
    res.json({ ok: true });
  }));
}
