import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Zeitzone der Versammlung. Sie gilt für den Server-Prozess UND für die Datenbank-Sitzung, damit "heute" (z. B. "erledigt am")
// überall dasselbe Datum ist, egal ob der Server oder der Container auf UTC läuft. Änderbar mit der Umgebungsvariable TZ.
export const TIMEZONE = (process.env.TZ ||= 'Europe/Berlin');

pg.types.setTypeParser(1082, (v) => v); // DATE als 'YYYY-MM-DD'-Text, ohne Zeitzonenfalle
pg.types.setTypeParser(20, (v) => Number(v)); // BIGINT

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://theotask@127.0.0.1:5432/theotask',
  max: 10,
  options: `-c timezone=${TIMEZONE}`, // CURRENT_DATE und now() in der Zeitzone der Versammlung
});
export const q = (text, params) => pool.query(text, params).then((r) => r.rows);

// Nur eine neutrale Voreinstellung für die E-Mail-Vorlage, keine Personen- oder Kartendaten.
export const DEFAULT_TEMPLATE = {
  head: 'Liebe Geschwister,\n\nhier die Ansagen für die kommende Zeit:',
  item: '• {titel}, Ansage am {ansage}\n{text}',
  foot: 'Herzliche Grüße',
};

// Nachfrage bei einer Person: eine Vorlage für genau eine Aufgabe, eine für mehrere. Platzhalter: {name} {aufgabe} {liste} {ich}
export const DEFAULT_FOLLOWUP = {
  subject: 'Kurze Nachfrage',
  one: 'Hallo {name},\n\nich wollte kurz nachfragen, wie es bei „{aufgabe}“ steht. Gibt es schon etwas Neues?\n\nDanke dir und liebe Grüße\n{ich}',
  many: 'Hallo {name},\n\nich wollte kurz nachfragen, wie es bei deinen Aufgaben steht:\n\n{liste}\n\nGibt es schon etwas Neues?\n\nDanke dir und liebe Grüße\n{ich}',
};

// Ältere Form {subject, msg} (eine Vorlage pro Aufgabe) auf die neue abbilden
export function normalizeFollowup(v) {
  const o = v && typeof v === 'object' ? v : {};
  const subject = typeof o.subject === 'string' && !o.subject.includes('{aufgabe}') ? o.subject : DEFAULT_FOLLOWUP.subject;
  const one = typeof o.one === 'string' && o.one.trim() ? o.one : typeof o.msg === 'string' && o.msg.trim() ? o.msg : DEFAULT_FOLLOWUP.one;
  const many = typeof o.many === 'string' && o.many.trim() ? o.many : DEFAULT_FOLLOWUP.many;
  return { subject, one, many };
}

export async function migrate() {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  await pool.query(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8'));
  await pool.query(
    "INSERT INTO settings(key, value) VALUES ('email_template', $1) ON CONFLICT (key) DO NOTHING",
    [JSON.stringify(DEFAULT_TEMPLATE)]
  );
  await pool.query(
    "INSERT INTO settings(key, value) VALUES ('followup_template', $1) ON CONFLICT (key) DO NOTHING",
    [JSON.stringify(DEFAULT_FOLLOWUP)]
  );
  // Name der Versammlung: bestehende Installationen behalten ihren bisherigen Namen, neue starten neutral
  const existing = (await pool.query('SELECT count(*)::int AS n FROM users')).rows[0].n > 0;
  await pool.query(
    "INSERT INTO settings(key, value) VALUES ('congregation', $1) ON CONFLICT (key) DO NOTHING",
    [JSON.stringify({ name: existing ? 'Spandau-Ost' : 'Musterstadt-Nord' })]
  );
}

// Name der Versammlung (Anmeldeseite, Kopfzeile)
export const getCongregation = async () => (await q("SELECT value FROM settings WHERE key='congregation'"))[0]?.value?.name || 'Musterstadt-Nord';
