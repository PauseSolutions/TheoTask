// Sicherung und Wiederherstellung: eine ZIP-Datei mit manifest.json, data.json und files/<id>.
// Zugänge und Passwörter sind bewusst NICHT enthalten.
import { createZip } from './zip.ts';
import yauzl from 'yauzl';
import type { Readable } from 'node:stream';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { BackupFileInfo } from '../../shared/types.ts';
import type { Writable } from 'node:stream';
import type { PoolClient } from 'pg';
import { pool, normalizeFollowup } from './db.ts';
import { CARD_FIELDS, KINDS, ROLES, RUBRIC_ICONS as ICONS, isId, isDate, eventError } from './validate.ts';

const FORMAT = 'theotask-backup';
const VERSION = 1;
const MAX_JSON = 200 * 1024 * 1024;
const MAX_FILE = 30 * 1024 * 1024;
const MAX_ENTRIES = 100000;
// Daten aus einer hochgeladenen Sicherung sind ungeprüft: erst validate() macht daraus feste Typen
type Raw = any;

const SAFE_MIME = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

export class BackupError extends Error {
  status = 400;
}
function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new BackupError(`Sicherung ungültig: ${msg}`);
}

// ------------------------------------------------------------ Erzeugen
async function snapshot() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const get = async (sql: string): Promise<Raw[]> => (await client.query(sql)).rows;
    const data = {
      people: await get('SELECT id, name, role, archived FROM people ORDER BY id'),
      projects: await get('SELECT id, name, start_date, end_date, archived, icon FROM projects ORDER BY id'),
      tags: await get('SELECT id, name FROM tags ORDER BY id'),
      rubrics: await get('SELECT id, name, icon, tone, position FROM rubrics ORDER BY id'),
      cards: await get('SELECT id, kind, title, note, status, due_date, announce_date, event_date, event_end, mail_by, channel, ref, url, rubric_id, confidential, project_id, archived, done_on, converted, created_at, updated_at FROM cards ORDER BY id'),
      card_people: await get('SELECT card_id, person_id FROM card_people ORDER BY card_id, person_id'),
      card_tags: await get('SELECT card_id, tag_id FROM card_tags ORDER BY card_id, tag_id'),
      comments: await get('SELECT id, card_id, kind, text, created_at FROM comments ORDER BY id'),
      subtasks: await get('SELECT id, card_id, position, title, done, done_on, created_at FROM subtasks ORDER BY id'),
      subtask_people: await get('SELECT subtask_id, person_id FROM subtask_people ORDER BY subtask_id, person_id'),
      attachments: await get('SELECT id, card_id, filename, stored_name, mime, size, created_at FROM attachments ORDER BY id'),
      settings: await get("SELECT key, value FROM settings WHERE key IN ('email_template', 'meeting_day', 'followup_template', 'congregation')"),
    };
    await client.query('COMMIT');
    return data;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export async function writeBackup(out: Writable, uploadDir: string) {
  const data = await snapshot();
  const present = new Set(data.attachments.filter((a) => fs.existsSync(path.join(uploadDir, a.stored_name))).map((a) => a.id));
  const manifest = {
    format: FORMAT,
    version: VERSION,
    created_at: new Date().toISOString(),
    counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])),
  };
  const exportData = { ...data, attachments: data.attachments.map(({ ...a }) => ({ ...a, has_file: present.has(a.id) })) };

  const zip = createZip(out);
  zip.add('manifest.json', JSON.stringify(manifest, null, 2));
  zip.add('data.json', JSON.stringify(exportData));
  for (const a of data.attachments) {
    if (present.has(a.id)) zip.addFile(`files/${a.id}`, path.join(uploadDir, a.stored_name));
  }
  await zip.finish();
  return manifest;
}

// ------------------------------------------------------------ Dateien im Sicherungsordner
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
export const BACKUP_NAME = /^(theotask|vor-import)-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.zip$/;

export function listBackups(dir: string): BackupFileInfo[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((n) => BACKUP_NAME.test(n))
    .map((name) => { const st = fs.statSync(path.join(dir, name)); return { name, size: st.size, created: st.mtime.toISOString(), kind: (name.startsWith('vor-import') ? 'vor-import' : 'auto') as BackupFileInfo['kind'] }; })
    .sort((a, b) => b.created.localeCompare(a.created));
}

// So viele automatische Sicherungen bleiben (einstellbar auf der Seite Sicherung); Sicherheitskopien vor Importen: die letzten 5
export const KEEP_DEFAULT = 14, KEEP_MIN = 1, KEEP_MAX = 90;
export const validKeep = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= KEEP_MIN && (n as number) <= KEEP_MAX;

function prune(dir: string, prefix: string, keep: number): void {
  const old = listBackups(dir).filter((b) => b.name.startsWith(prefix)).slice(keep);
  for (const b of old) fs.unlinkSync(path.join(dir, b.name));
}

export async function createBackupFile(dir: string, uploadDir: string, prefix = 'theotask', keep = KEEP_DEFAULT): Promise<string> {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const name = `${prefix}-${stamp()}.zip`;
  const tmp = path.join(dir, `${name}.part`);
  try {
    await writeBackup(fs.createWriteStream(tmp, { mode: 0o600 }), uploadDir);
    fs.renameSync(tmp, path.join(dir, name));
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  prune(dir, prefix, prefix === 'theotask' ? keep : 5);
  return name;
}

// ------------------------------------------------------------ Lesen
// Safari und der Finder entpacken heruntergeladene ZIP-Dateien gern selbst. Packt man den Ordner wieder zusammen, liegen
// manifest.json und data.json eine Ebene tiefer (und __MACOSX/ kommt dazu). Das gleichen wir aus.
function withoutWrapper(map: Map<string, yauzl.Entry>): Map<string, yauzl.Entry> {
  if (map.has('manifest.json')) return map;
  const names = [...map.keys()].filter((n) => !n.startsWith('__MACOSX/') && !n.endsWith('.DS_Store'));
  const m = names.find((n) => /^[^/]+\/manifest\.json$/.test(n));
  if (!m) return map;
  const prefix = m.slice(0, m.indexOf('/') + 1);
  const out = new Map<string, yauzl.Entry>();
  for (const [n, e] of map) if (n.startsWith(prefix)) out.set(n.slice(prefix.length), e);
  return out;
}
const openZip = (file: string) => new Promise<yauzl.ZipFile>((res, rej) => yauzl.open(file, { lazyEntries: true, autoClose: false, validateEntrySizes: true }, (e, z) => (e || !z ? rej(new BackupError('Das ist keine gültige ZIP-Datei.')) : res(z))));
const listEntries = (zip: yauzl.ZipFile) => new Promise<Map<string, yauzl.Entry>>((res, rej) => {
  const map = new Map<string, yauzl.Entry>();
  zip.on('entry', (e) => {
    if (map.size >= MAX_ENTRIES) return rej(new BackupError('Sicherung ungültig: zu viele Einträge.'));
    map.set(e.fileName, e);
    zip.readEntry();
  });
  zip.on('end', () => res(withoutWrapper(map)));
  zip.on('error', () => rej(new BackupError('Die ZIP-Datei ist beschädigt.')));
  zip.readEntry();
});
const openStream = (zip: yauzl.ZipFile, entry: yauzl.Entry) => new Promise<Readable>((res, rej) => zip.openReadStream(entry, (e, s) => (e || !s ? rej(new BackupError('Die ZIP-Datei ist beschädigt.')) : res(s))));
async function readJson(zip: yauzl.ZipFile, entry: yauzl.Entry | undefined, max: number): Promise<Raw> {
  check(entry, 'Datei fehlt');
  check(entry.uncompressedSize <= max, 'Datei zu groß');
  const s = await openStream(zip, entry);
  const chunks: Buffer[] = [];
  for await (const c of s) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new BackupError('Sicherung ungültig: kein gültiges JSON.'); }
}

// ------------------------------------------------------------ Prüfen und vereinheitlichen
const str = (v: unknown, max: number, min = 0): v is string => typeof v === 'string' && v.length >= min && v.length <= max;
const when = (v: unknown): string => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : new Date().toISOString());
const arr = (x: unknown): Raw[] => (Array.isArray(x) ? x : []);
const list = (x: unknown, name: string): Raw[] => { check(Array.isArray(x) && x.length <= MAX_ENTRIES, `${name} fehlt`); return x; };
function uniqueIds(rows: { id: unknown }[], name: string): Set<number> {
  const s = new Set<number>();
  for (const r of rows) {
    check(isId(r.id), `${name}: ungültige ID`);
    check(!s.has(r.id), `${name}: doppelte ID ${r.id}`);
    s.add(r.id);
  }
  return s;
}

const CARD_DEFAULTS = { note: '', status: 'offen', due_date: null, announce_date: null, event_date: null, event_end: null, mail_by: null, channel: 'Ansage', ref: '', url: '', rubric_id: null, confidential: false, project_id: null, archived: false, done_on: null, converted: false };

export function validate(d: Raw) {
  check(d && typeof d === 'object', 'leer');
  const people = list(d.people, 'people').map((p) => {
    const role = p.role === 'Extern' || p.role === 'Ohne Amt' ? 'Verkündiger' : p.role; // ältere Sicherungen
    check(str(p.name, 80, 1) && p.name.trim() && ROLES.includes(role) && typeof p.archived === 'boolean', 'Person ungültig');
    return { id: p.id, name: p.name.trim(), role, archived: p.archived };
  });
  const personIds = uniqueIds(people, 'people');
  check(new Set(people.map((p) => p.name)).size === people.length, 'doppelte Personennamen');

  const projects = list(d.projects, 'projects').map((p) => {
    const end = p.end_date === undefined ? null : p.end_date;
    const start = p.start_date === undefined ? null : p.start_date;
    check(str(p.name, 80, 1) && (end === null || isDate(end)) && (start === null || isDate(start)) && !(start && end && end < start) && typeof p.archived === 'boolean', 'Projekt ungültig');
    const ic = p.icon === undefined ? 'briefcase' : p.icon;
    check(typeof ic === 'string' && ICONS.includes(ic), 'Projekt ungültig');
    return { id: p.id, name: p.name.trim(), start_date: start, end_date: end, archived: p.archived, icon: ic };
  });
  const projectIds = uniqueIds(projects, 'projects');

  const tags = list(d.tags, 'tags').map((t) => { check(str(t.name, 40, 1), 'Tag ungültig'); return { id: t.id, name: t.name.trim() }; });
  const tagIds = uniqueIds(tags, 'tags');
  check(new Set(tags.map((t) => t.name)).size === tags.length, 'doppelte Tags');

  const rubrics = arr(d.rubrics).map((r) => {
    check(str(r.name, 40, 1) && ICONS.includes(r.icon) && Number.isInteger(r.tone) && r.tone >= 0 && r.tone <= 5, 'Rubrik ungültig');
    return { id: r.id, name: r.name.trim(), icon: r.icon, tone: r.tone, position: Number.isInteger(r.position) ? r.position : 0 };
  });

  const cards = list(d.cards, 'cards').map((c) => {
    check(KINDS.includes(c.kind), 'Kartenart ungültig');
    const out: Raw = { id: c.id, kind: c.kind, ...CARD_DEFAULTS };
    // ältere Sicherungen: Rubrik stand als Text an der Karte
    if (typeof c.rubric === 'string' && c.rubric.trim() && c.rubric_id === undefined) {
      let r = rubrics.find((x) => x.name === c.rubric.trim().slice(0, 40));
      if (!r) { r = { id: Math.max(0, ...rubrics.map((x) => (Number.isInteger(x.id) ? x.id : 0))) + 1, name: c.rubric.trim().slice(0, 40), icon: 'folder', tone: 5, position: rubrics.length + 1 }; rubrics.push(r); }
      out.rubric_id = r.id;
    }
    const src = c.status === 'zugesagt' ? { ...c, status: 'gefragt' } : c; // ältere Sicherungen
    for (const [k, fn] of Object.entries(CARD_FIELDS)) {
      if (!(k in src)) continue;
      const v = fn(src[k]);
      check(v !== undefined, `Feld ${k} ungültig`);
      out[k] = v;
    }
    check(typeof out.title === 'string' && out.title, 'Karte ohne Titel');
    if (out.kind === 'event') check(!eventError(out.event_date, out.event_end), 'Termin ungültig');
    else { out.event_date = null; out.event_end = null; }
    check(out.project_id === null || projectIds.has(out.project_id), 'Karte verweist auf unbekanntes Projekt');
    out.created_at = when(c.created_at);
    out.updated_at = when(c.updated_at);
    return out;
  });
  const rubricIds = uniqueIds(rubrics, 'rubrics');
  check(new Set(rubrics.map((r) => r.name)).size === rubrics.length, 'doppelte Rubriken');
  for (const c of cards) check(c.rubric_id === null || rubricIds.has(c.rubric_id), 'Karte verweist auf unbekannte Rubrik');
  const cardIds = uniqueIds(cards, 'cards');

  const pairs = (rows: unknown, name: string, a: string, b: string, setB: Set<number>) => list(rows, name).map((r) => {
    check(cardIds.has(r[a]) && setB.has(r[b]), `${name}: unbekannter Verweis`);
    return { [a]: r[a], [b]: r[b] };
  });
  const card_people = pairs(d.card_people, 'card_people', 'card_id', 'person_id', personIds);
  const card_tags = pairs(d.card_tags, 'card_tags', 'card_id', 'tag_id', tagIds);

  // Teilaufgaben (ältere Sicherungen haben keine)
  const subtasks = arr(d.subtasks).map((s) => {
    check(cardIds.has(s.card_id) && str(s.title, 500, 1) && Number.isInteger(s.id) && typeof s.done === 'boolean', 'Schritt ungültig');
    return { id: s.id, card_id: s.card_id, position: Number.isInteger(s.position) ? s.position : 0, title: s.title, done: s.done, done_on: s.done && isDate(s.done_on) ? s.done_on : null, created_at: when(s.created_at) };
  });
  const stepIds = uniqueIds(subtasks, 'subtasks');
  const subtask_people = arr(d.subtask_people).map((r) => {
    check(stepIds.has(r.subtask_id) && personIds.has(r.person_id), 'Schritt: unbekannter Verweis');
    return { subtask_id: r.subtask_id, person_id: r.person_id };
  });

  const comments = list(d.comments, 'comments').map((c) => {
    check(cardIds.has(c.card_id) && ['comment', 'history'].includes(c.kind) && str(c.text, 20000, 1), 'Kommentar ungültig');
    return { id: c.id, card_id: c.card_id, kind: c.kind, text: c.text, created_at: when(c.created_at) };
  });
  uniqueIds(comments, 'comments');

  const attachments = list(d.attachments, 'attachments').map((a) => {
    check(cardIds.has(a.card_id) && str(a.filename, 200, 1), 'Anhang ungültig');
    const filename = a.filename.replace(/[\x00-\x1f\\/]/g, '_');
    return { id: a.id, card_id: a.card_id, filename, mime: SAFE_MIME.has(a.mime) ? a.mime : 'application/octet-stream', size: Number.isFinite(a.size) ? a.size : 0, created_at: when(a.created_at), has_file: a.has_file !== false };
  });
  uniqueIds(attachments, 'attachments');

  let template = null;
  const t = arr(d.settings).find((s) => s && s.key === 'email_template');
  if (t) {
    const v = t.value;
    check(v && str(v.head, 5000) && str(v.item, 5000) && str(v.foot, 5000), 'E-Mail-Vorlage ungültig');
    template = { head: v.head, item: v.item, foot: v.foot };
  }
  const cg = arr(d.settings).find((s) => s && s.key === 'congregation');
  const congregation = cg && str(cg.value?.name, 60, 1) ? cg.value.name.trim() : null;
  const md = arr(d.settings).find((s) => s && s.key === 'meeting_day');
  const meetingDay = md && Number.isInteger(md.value?.day) && md.value.day >= 0 && md.value.day <= 6 ? md.value.day : null;
  const fu = arr(d.settings).find((s) => s && s.key === 'followup_template');
  const fv = fu?.value;
  const followup = fv && typeof fv === 'object' && str(fv.subject ?? '', 300) && [fv.one, fv.many, fv.msg].every((x) => x === undefined || str(x, 5000)) ? normalizeFollowup(fv) : null;
  return { people, projects, tags, rubrics, cards, card_people, card_tags, comments, attachments, subtasks, subtask_people, template, meetingDay, followup, congregation };
}

// ------------------------------------------------------------ Einspielen (ersetzt alle Daten)
async function bulk(client: PoolClient, table: string, cols: [string, string][], rows: unknown[]): Promise<void> {
  if (!rows.length) return;
  const sel = cols.map(([n]) => n).join(', ');
  const def = cols.map(([n, t]) => `${n} ${t}`).join(', ');
  await client.query(`INSERT INTO ${table}(${sel}) SELECT ${sel} FROM json_to_recordset($1::json) AS x(${def})`, [JSON.stringify(rows)]);
}

export async function importBackup(zipPath: string, uploadDir: string) {
  const zip = await openZip(zipPath);
  const written: string[] = [];
  let committed = false;
  try {
    const entries = await listEntries(zip);
    check(entries.get('manifest.json') && entries.get('data.json'), 'Das ist keine TheoTask-Sicherung (manifest.json oder data.json fehlt). Bitte die ZIP-Datei unverändert hochladen, so wie sie unter „Sicherung herunterladen“ entstanden ist, und nicht entpacken');
    const manifest = await readJson(zip, entries.get('manifest.json'), 1024 * 1024);
    check(manifest.format === FORMAT, 'falsches Dateiformat');
    check(manifest.version === VERSION, `Version ${manifest.version} wird nicht unterstützt`);
    const data = validate(await readJson(zip, entries.get('data.json'), MAX_JSON));

    // Dateien zuerst unter neuen, zufälligen Namen ablegen
    const keep: Raw[] = [];
    let missing = 0;
    for (const a of data.attachments) {
      const e = entries.get(`files/${a.id}`);
      if (!a.has_file || !e) { missing += 1; continue; }
      check(e.uncompressedSize <= MAX_FILE, `Datei ${a.filename} zu groß`);
      const stored = crypto.randomBytes(24).toString('hex');
      written.push(stored);
      await pipeline(await openStream(zip, e), fs.createWriteStream(path.join(uploadDir, stored), { mode: 0o600 }));
      keep.push({ ...a, stored_name: stored, size: e.uncompressedSize });
    }

    const oldFiles = (await pool.query('SELECT stored_name FROM attachments')).rows.map((r) => r.stored_name);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Zuordnung "Das bin ich" merken. Personen NICHT per TRUNCATE ... CASCADE leeren, das würde auch alle Zugänge löschen.
      const meRows = (await client.query('SELECT u.id, p.name FROM users u JOIN people p ON p.id = u.person_id')).rows;
      await client.query('TRUNCATE subtask_people, subtasks, card_people, card_tags, comments, attachments, cards, projects, tags, rubrics RESTART IDENTITY');
      await client.query('DELETE FROM people');
      await bulk(client, 'people', [['id', 'int'], ['name', 'text'], ['role', 'text'], ['archived', 'boolean']], data.people);
      for (const m of meRows) await client.query('UPDATE users SET person_id = (SELECT id FROM people WHERE lower(name) = lower($2) LIMIT 1) WHERE id = $1', [m.id, m.name]);
      await bulk(client, 'projects', [['id', 'int'], ['name', 'text'], ['start_date', 'date'], ['end_date', 'date'], ['archived', 'boolean'], ['icon', 'text']], data.projects);
      await bulk(client, 'tags', [['id', 'int'], ['name', 'text']], data.tags);
      await bulk(client, 'rubrics', [['id', 'int'], ['name', 'text'], ['icon', 'text'], ['tone', 'int'], ['position', 'int']], data.rubrics);
      await bulk(client, 'cards', [['id', 'int'], ['kind', 'text'], ['title', 'text'], ['note', 'text'], ['status', 'text'], ['due_date', 'date'], ['announce_date', 'date'], ['event_date', 'date'], ['event_end', 'date'], ['mail_by', 'date'], ['channel', 'text'], ['ref', 'text'], ['url', 'text'], ['rubric_id', 'int'], ['confidential', 'boolean'], ['project_id', 'int'], ['archived', 'boolean'], ['done_on', 'date'], ['converted', 'boolean'], ['created_at', 'timestamptz'], ['updated_at', 'timestamptz']], data.cards);
      await bulk(client, 'subtasks', [['id', 'int'], ['card_id', 'int'], ['position', 'int'], ['title', 'text'], ['done', 'boolean'], ['done_on', 'date'], ['created_at', 'timestamptz']], data.subtasks);
      await bulk(client, 'subtask_people', [['subtask_id', 'int'], ['person_id', 'int']], data.subtask_people);
      await bulk(client, 'card_people', [['card_id', 'int'], ['person_id', 'int']], data.card_people);
      await bulk(client, 'card_tags', [['card_id', 'int'], ['tag_id', 'int']], data.card_tags);
      await bulk(client, 'comments', [['id', 'int'], ['card_id', 'int'], ['kind', 'text'], ['text', 'text'], ['created_at', 'timestamptz']], data.comments);
      await bulk(client, 'attachments', [['id', 'int'], ['card_id', 'int'], ['filename', 'text'], ['stored_name', 'text'], ['mime', 'text'], ['size', 'bigint'], ['created_at', 'timestamptz']], keep);
      for (const t of ['people', 'projects', 'tags', 'rubrics', 'cards', 'comments', 'attachments', 'subtasks']) {
        await client.query(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), GREATEST((SELECT COALESCE(MAX(id), 0) FROM ${t}), 1), (SELECT COUNT(*) > 0 FROM ${t}))`);
      }
      if (data.template) {
        await client.query("INSERT INTO settings(key, value) VALUES ('email_template', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify(data.template)]);
      }
      if (data.congregation) {
        await client.query("INSERT INTO settings(key, value) VALUES ('congregation', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ name: data.congregation })]);
      }
      if (data.followup) {
        await client.query("INSERT INTO settings(key, value) VALUES ('followup_template', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify(data.followup)]);
      }
      if (data.meetingDay !== null && data.meetingDay !== undefined) {
        await client.query("INSERT INTO settings(key, value) VALUES ('meeting_day', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ day: data.meetingDay })]);
      }
      await client.query('COMMIT');
      committed = true;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
    for (const f of oldFiles) fs.promises.unlink(path.join(uploadDir, f)).catch(() => {});
    return { people: data.people.length, projects: data.projects.length, tags: data.tags.length, cards: data.cards.length, attachments: keep.length, missing_files: missing };
  } catch (e) {
    if (!committed) for (const f of written) fs.rmSync(path.join(uploadDir, f), { force: true });
    throw e;
  } finally {
    zip.close();
  }
}
