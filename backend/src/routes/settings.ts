import type { Express } from 'express';
import { q } from '../db.ts';
import { isId } from '../validate.ts';
import { wrap, bad } from '../http.ts';

export default function settingsRoutes(app: Express): void {
  // Welche Person in der Liste bin ich? Gilt nur für den angemeldeten Zugang.
  app.put('/api/me/person', wrap(async (req, res) => {
    const pid = req.body?.person_id;
    if (pid !== null && !isId(pid)) return bad(res);
    if (pid !== null && !(await q('SELECT 1 FROM people WHERE id=$1', [pid]))[0]) return bad(res);
    await q('UPDATE users SET person_id=$2 WHERE id=$1', [req.user.id, pid]);
    res.json({ person_id: pid });
  }));

  // Vorlage für die Nachfrage bei Beteiligten (E-Mail und WhatsApp). Platzhalter: {name} {aufgabe} {ich}
  app.put('/api/settings/followup_template', wrap(async (req, res) => {
    const { subject, one, many } = req.body || {};
    const okText = (v: unknown) => typeof v === 'string' && v.trim() && v.length <= 5000;
    if (typeof subject !== 'string' || subject.length > 300 || !okText(one) || !okText(many)) return bad(res);
    await q("INSERT INTO settings(key, value) VALUES ('followup_template', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ subject, one, many })]);
    res.json({ subject, one, many });
  }));

  // Name der Versammlung (Anmeldeseite, Kopfzeile, Fenstertitel)
  app.put('/api/settings/congregation', wrap(async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 60) return bad(res);
    await q("INSERT INTO settings(key, value) VALUES ('congregation', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ name })]);
    res.json({ congregation: name });
  }));

  // Wochentag der Zusammenkunft (0 = Sonntag ... 6 = Samstag). Bekanntmachungen werden dafür geplant.
  app.put('/api/settings/meeting_day', wrap(async (req, res) => {
    const day = req.body?.day;
    if (!Number.isInteger(day) || day < 0 || day > 6) return bad(res);
    await q("INSERT INTO settings(key, value) VALUES ('meeting_day', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ day })]);
    res.json({ meeting_day: day });
  }));

  app.put('/api/settings/email_template', wrap(async (req, res) => {
    const { head, item, foot } = req.body || {};
    if (![head, item, foot].every((v) => typeof v === 'string' && v.length <= 5000)) return bad(res);
    await q("INSERT INTO settings(key, value) VALUES ('email_template', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ head, item, foot })]);
    res.json({ head, item, foot });
  }));
}
