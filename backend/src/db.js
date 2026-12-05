import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

pg.types.setTypeParser(1082, (v) => v); // DATE als 'YYYY-MM-DD'-Text, ohne Zeitzonenfalle
pg.types.setTypeParser(20, (v) => Number(v)); // BIGINT

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://theotask@127.0.0.1:5432/theotask',
  max: 10,
});
export const q = (text, params) => pool.query(text, params).then((r) => r.rows);

// Nur eine neutrale Voreinstellung für die E-Mail-Vorlage, keine Personen- oder Kartendaten.
export const DEFAULT_TEMPLATE = {
  head: 'Liebe Geschwister,\n\nhier die Ansagen für die kommende Zeit:',
  item: '• {titel}, Ansage am {ansage}\n{text}',
  foot: 'Herzliche Grüße',
};

export async function migrate() {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  await pool.query(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8'));
  await pool.query(
    "INSERT INTO settings(key, value) VALUES ('email_template', $1) ON CONFLICT (key) DO NOTHING",
    [JSON.stringify(DEFAULT_TEMPLATE)]
  );
}
