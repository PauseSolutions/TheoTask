import type { Express } from 'express';
import { q, DEFAULT_TEMPLATE, normalizeFollowup, getCongregation } from '../db.ts';
import { wrap } from '../http.ts';

export default function bootstrapRoutes(app: Express): void {
  app.get('/api/bootstrap', wrap(async (req, res) => {
    const [people, projects, rubrics, tpl, md, fu] = await Promise.all([
      q('SELECT id, name, role, archived FROM people ORDER BY archived, lower(name)'),
      q('SELECT id, name, start_date, end_date, archived, icon FROM projects ORDER BY archived, id'),
      q('SELECT id, name, icon, tone, position FROM rubrics ORDER BY position, id'),
      q("SELECT value FROM settings WHERE key='email_template'"),
      q("SELECT value FROM settings WHERE key='meeting_day'"),
      q("SELECT value FROM settings WHERE key='followup_template'"),
    ]);
    // Heißt der Zugang wie eine Person (lennart = Lennart), wird er ihr automatisch zugeordnet ("Das bin ich")
    let user = req.user;
    if (!user.person_id) {
      const m = people.find((p) => !p.archived && p.name.trim().toLowerCase() === String(user.username).trim().toLowerCase());
      if (m) { await q('UPDATE users SET person_id=$2 WHERE id=$1', [user.id, m.id]); user = { ...user, person_id: m.id }; }
    }
    res.json({ user, people, projects, rubrics, template: tpl[0]?.value || DEFAULT_TEMPLATE, meeting_day: Number.isInteger(md[0]?.value?.day) ? md[0].value.day : 4, followup: normalizeFollowup(fu[0]?.value), congregation: await getCongregation() });
  }));
}
