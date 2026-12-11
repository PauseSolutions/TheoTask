import { q } from '../db.js';
import { bool } from '../validate.js';
import { wrap, bad, cleanName, ROLES } from '../http.js';

export default function peopleRoutes(app) {
  app.post('/api/people', wrap(async (req, res) => {
    const name = cleanName(req.body?.name);
    const role = ROLES(req.body?.role || 'Ältester');
    if (!name || !role) return bad(res);
    const r = await q('INSERT INTO people(name, role) VALUES ($1,$2) RETURNING id, name, role, archived', [name, role]);
    res.status(201).json(r[0]);
  }));
  app.patch('/api/people/:id', wrap(async (req, res) => {
    const b = req.body || {};
    const sets = [], vals = [Number(req.params.id)];
    if ('name' in b) { const v = cleanName(b.name); if (!v) return bad(res); vals.push(v); sets.push(`name=$${vals.length}`); }
    if ('role' in b) { const v = ROLES(b.role); if (!v) return bad(res); vals.push(v); sets.push(`role=$${vals.length}`); }
    if ('archived' in b) { const v = bool(b.archived); if (v === undefined) return bad(res); vals.push(v); sets.push(`archived=$${vals.length}`); }
    if (!sets.length) return bad(res);
    const r = await q(`UPDATE people SET ${sets.join(',')} WHERE id=$1 RETURNING id, name, role, archived`, vals);
    r[0] ? res.json(r[0]) : res.status(404).json({ error: 'Nicht gefunden.' });
  }));
}
