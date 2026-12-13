import type { Express } from 'express';
import { writeWorkbook, type Sheet } from '../xlsx.ts';

type ExportRow = { id: number; title: string; status: string; due_date: string | null; project: string | null; who: string[]; who_ids: number[] };
import { q } from '../db.ts';
import { wrap } from '../http.ts';

export default function exportRoutes(app: Express): void {
  app.get('/api/export/tasks.xlsx', wrap(async (req, res) => {
    const personId = req.query.person ? Number(req.query.person) : null;
    const projectId = req.query.project ? Number(req.query.project) : null;
    const split = req.query.split === '1';
    const rows = await q<ExportRow>(
      `SELECT c.id, c.title, c.status, c.due_date, p.name AS project,
         COALESCE((SELECT json_agg(pe.name ORDER BY pe.name) FROM card_people cp JOIN people pe ON pe.id=cp.person_id WHERE cp.card_id=c.id), '[]'::json) AS who,
         COALESCE((SELECT json_agg(cp.person_id) FROM card_people cp WHERE cp.card_id=c.id), '[]'::json) AS who_ids
       FROM cards c LEFT JOIN projects p ON p.id=c.project_id
       WHERE c.kind='task' AND NOT c.archived
       ORDER BY c.due_date NULLS LAST, c.id`
    );
    const byProject = projectId ? new Set((await q("SELECT id FROM cards WHERE kind='task' AND project_id=$1", [projectId])).map((x) => x.id)) : null;
    const list = rows.filter((r) => (!personId || r.who_ids.includes(personId)) && (!byProject || byProject.has(r.id)));

    const columns = [
      { header: 'Projekt', width: 26 },
      { header: 'Aufgabe', width: 56 },
      { header: 'Zuständig', width: 28 },
      { header: 'Stand', width: 14 },
      { header: 'Wiedervorlage', width: 18, date: true },
    ];
    const stand = (s: string) => (s[0] ?? '').toUpperCase() + s.slice(1);
    const sheet = (name: string, data: ExportRow[]): Sheet => ({ name, columns, rows: data.map((r) => [r.project || '', r.title, r.who.join(', '), stand(r.status), r.due_date ? String(r.due_date).slice(0, 10) : null]) });
    const sheets = [sheet('Alle', list)];
    if (split && !personId) {
      const people = await q('SELECT id, name FROM people WHERE NOT archived ORDER BY lower(name)');
      for (const p of people) {
        const own = list.filter((r) => r.who_ids.includes(p.id));
        if (own.length) sheets.push(sheet(p.name, own));
      }
    }
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Aufgaben.xlsx"');
    await writeWorkbook(res, sheets);
  }));
}
