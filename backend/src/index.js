import express from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { simpleParser } from 'mailparser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate, pool, q, DEFAULT_TEMPLATE, normalizeFollowup } from './db.js';
import { isId, isDate, text, oneOf, bool, CARD_FIELDS, KINDS, RUBRIC_ICONS, eventError } from './validate.js';
import { BackupError, createBackupFile, importBackup, listBackups, writeBackup, BACKUP_NAME } from './backup.js';
import {
  COOKIE, MIN_PASSWORD, parseCookies, hashPassword, verifyPassword, createSession, destroySession,
  destroyOtherSessions, userFromToken, cleanupSessions, setSessionCookie, clearSessionCookie,
  lockedFor, recordFail, recordSuccess,
} from './auth.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1'; // lokal nur Loopback; im Container 0.0.0.0, davor sitzt dein Proxy
// Betrieb hinter einem Proxy: TRUST_PROXY = IP (oder Netz) deines Proxys, ALLOW_FROM = wer den Port überhaupt erreichen darf,
// PUBLIC_HOST = Adresse, unter der die App im Browser erreichbar ist (z. B. cockpit.example.org)
const TRUST_PROXY = (process.env.TRUST_PROXY || '').trim();
const PUBLIC_HOST = (process.env.PUBLIC_HOST || '').trim().toLowerCase();
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(here, '../../frontend/dist');
fs.mkdirSync(UPLOAD_DIR, { recursive: true, mode: 0o700 });

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', TRUST_PROXY ? TRUST_PROXY.split(',').map((s) => s.trim()).filter(Boolean) : 'loopback'); // X-Forwarded-* nur vom eigenen Proxy

// Wer den Port erreichen darf. Ohne ALLOW_FROM: jeder, der ihn erreicht (dann Firewall/Proxy davor verlassen).
const ALLOW_FROM = (process.env.ALLOW_FROM || '').split(',').map((s) => s.trim()).filter(Boolean);
if (ALLOW_FROM.length) {
  const list = new net.BlockList();
  for (const a of ALLOW_FROM) {
    const [ip, bits] = a.split('/');
    const fam = net.isIP(ip) === 6 ? 'ipv6' : 'ipv4';
    if (bits) list.addSubnet(ip, Number(bits), fam); else list.addAddress(ip, fam);
  }
  list.addAddress('127.0.0.1', 'ipv4'); list.addAddress('::1', 'ipv6');
  app.use((req, res, next) => {
    const raw = req.socket.remoteAddress || '';
    const ip = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
    if (list.check(ip, net.isIP(ip) === 6 ? 'ipv6' : 'ipv4')) return next();
    req.socket.destroy();
  });
}

// ---------- Sicherheits-Header
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
  );
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(express.json({ limit: '1mb' }));

// ---------- CSRF-Schutz: SameSite=Strict plus Pflicht-Header plus Origin-Prüfung bei Schreibzugriffen
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-requested-with') !== 'theotask') return res.status(403).json({ error: 'Anfrage abgelehnt.' });
  const origin = req.get('origin');
  if (origin) {
    let ok = false;
    try {
      const h = new URL(origin).host.toLowerCase();
      // Host-Kopf, bei vertrauenswürdigem Proxy zusätzlich X-Forwarded-Host, dazu die festgelegte öffentliche Adresse
      ok = h === (req.get('host') || '').toLowerCase() || (!!TRUST_PROXY && new URL(origin).hostname.toLowerCase() === (req.hostname || '').toLowerCase()) || (!!PUBLIC_HOST && h === PUBLIC_HOST);
    } catch { /* ungültig */ }
    if (!ok) return res.status(403).json({ error: 'Anfrage abgelehnt.' });
  }
  next();
});

// Ids in der Adresse: nur echte positive Ganzzahlen im Bereich der Datenbank (int4), sonst gleich "nicht gefunden" statt Serverfehler
app.param('id', (req, res, next, v) => (/^[1-9]\d{0,9}$/.test(v) && Number(v) <= 2147483647 ? next() : res.status(404).json({ error: 'Nicht gefunden.' })));

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const bad = (res, msg = 'Ungültige Eingabe.') => res.status(400).json({ error: msg });

// ---------- Anmeldung
const getCongregation = async () => (await q("SELECT value FROM settings WHERE key='congregation'"))[0]?.value?.name || 'Musterstadt-Nord';

app.get('/api/auth/status', wrap(async (req, res) => {
  const [{ n }] = await q('SELECT count(*)::int AS n FROM users');
  const token = parseCookies(req.headers.cookie)[COOKIE];
  const user = await userFromToken(token);
  res.json({ hasUsers: n > 0, user, congregation: await getCongregation() });
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase().slice(0, 60);
  const password = String(req.body?.password || '').slice(0, 500);
  const keys = [`ip:${req.ip}`, `user:${username}`];
  const wait = lockedFor(keys);
  if (wait > 0) {
    res.setHeader('Retry-After', Math.ceil(wait / 1000));
    return res.status(429).json({ error: `Zu viele Versuche. Bitte in ${Math.ceil(wait / 60000)} Min. erneut versuchen.` });
  }
  const [u] = await q('SELECT id, username, password_hash FROM users WHERE username=$1', [username]);
  const ok = await verifyPassword(password, u?.password_hash);
  if (!u || !ok) {
    recordFail(keys);
    return res.status(401).json({ error: 'Benutzername oder Passwort falsch.' });
  }
  recordSuccess(keys);
  const token = await createSession(u.id, req.ip);
  await q('UPDATE users SET last_login=now() WHERE id=$1', [u.id]);
  setSessionCookie(res, token);
  res.json({ user: { id: u.id, username: u.username } });
}));

app.post('/api/auth/logout', wrap(async (req, res) => {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) await destroySession(token);
  clearSessionCookie(res);
  res.json({ ok: true });
}));

// ---------- ab hier nur mit gültiger Sitzung
app.use('/api', wrap(async (req, res, next) => {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  const user = await userFromToken(token);
  if (!user) return res.status(401).json({ error: 'Nicht angemeldet.' });
  req.user = user;
  req.token = token;
  next();
}));

app.post('/api/auth/password', wrap(async (req, res) => {
  const oldPw = String(req.body?.old || '');
  const newPw = String(req.body?.new || '');
  if (newPw.length < MIN_PASSWORD || newPw.length > 500) return bad(res, `Neues Passwort: mindestens ${MIN_PASSWORD} Zeichen.`);
  const [u] = await q('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
  if (!(await verifyPassword(oldPw, u.password_hash))) return res.status(403).json({ error: 'Altes Passwort falsch.' });
  await q('UPDATE users SET password_hash=$2 WHERE id=$1', [req.user.id, await hashPassword(newPw)]);
  await destroyOtherSessions(req.user.id, req.token);
  res.json({ ok: true });
}));

// ---------- Hilfen für Eingaben
function pickFields(body, only) {
  const out = {};
  for (const [k, check] of Object.entries(CARD_FIELDS)) {
    if (only && !only.includes(k)) continue;
    if (!(k in (body || {}))) continue;
    const v = check(body[k]);
    if (v === undefined) throw Object.assign(new Error(`Ungültiges Feld: ${k}`), { status: 400 });
    out[k] = v;
  }
  return out;
}
const idList = (v) => {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 200 || !v.every(isId)) throw Object.assign(new Error('Ungültige Liste.'), { status: 400 });
  return [...new Set(v)];
};

const CARD_SELECT = `
  SELECT c.*,
    COALESCE((SELECT json_agg(person_id ORDER BY person_id) FROM card_people WHERE card_id=c.id), '[]'::json) AS person_ids,
    (SELECT count(*)::int FROM attachments a WHERE a.card_id=c.id) AS attachment_count,
    COALESCE((SELECT json_agg(json_build_object('id', a.id, 'filename', a.filename, 'mime', a.mime, 'size', a.size) ORDER BY a.id) FROM attachments a WHERE a.card_id=c.id), '[]'::json) AS files,
    (SELECT count(*)::int FROM comments m WHERE m.card_id=c.id AND m.kind='comment') AS comment_count,
    COALESCE((SELECT json_agg(json_build_object('id', s.id, 'title', s.title, 'done', s.done, 'done_on', s.done_on,
      'person_ids', COALESCE((SELECT json_agg(sp.person_id ORDER BY sp.person_id) FROM subtask_people sp WHERE sp.subtask_id=s.id), '[]'::json)) ORDER BY s.position, s.id)
      FROM subtasks s WHERE s.card_id=c.id), '[]'::json) AS subtasks
  FROM cards c`;

async function cardById(id_, client = pool) {
  const r = await client.query(`${CARD_SELECT} WHERE c.id=$1`, [id_]);
  return r.rows[0] || null;
}

async function setLinks(client, cardId, table, col, ids) {
  await client.query(`DELETE FROM ${table} WHERE card_id=$1`, [cardId]);
  if (ids.length) await client.query(`INSERT INTO ${table}(card_id, ${col}) SELECT $1, unnest($2::int[])`, [cardId, ids]);
}

async function addHistory(client, cardId, msg) {
  await client.query("INSERT INTO comments(card_id, kind, text) VALUES ($1,'history',$2)", [cardId, msg]);
}
const deDate = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' }) : 'keine');

// ---------- Start-Daten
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

// ---------- Personen
const ROLES = oneOf('Ältester', 'DAG', 'Verkündiger');
const cleanName = (v) => (typeof v === 'string' && v.trim() && v.trim().length <= 80 ? v.trim() : undefined);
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

// ---------- Projekte
const endDate = (v) => (v === null || v === undefined ? null : isDate(v) ? v : undefined);
app.post('/api/projects', wrap(async (req, res) => {
  const name = cleanName(req.body?.name);
  const end = endDate(req.body?.end_date);
  const start = endDate(req.body?.start_date);
  if (!name || end === undefined || start === undefined || (start && end && end < start)) return bad(res);
  res.status(201).json((await q('INSERT INTO projects(name, start_date, end_date) VALUES ($1,$2,$3) RETURNING id, name, start_date, end_date, archived, icon', [name, start, end]))[0]);
}));
app.patch('/api/projects/:id', wrap(async (req, res) => {
  const b = req.body || {};
  const sets = [], vals = [Number(req.params.id)];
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
  r[0] ? res.json(r[0]) : res.status(404).json({ error: 'Nicht gefunden.' });
}));

// Löschen: die Aufgaben bleiben erhalten und stehen danach ohne Projekt
app.delete('/api/projects/:id', wrap(async (req, res) => {
  await q('DELETE FROM projects WHERE id=$1', [Number(req.params.id)]);
  res.json({ ok: true });
}));

// ---------- Rubriken (für Infos)
const tone = (v) => (Number.isInteger(v) && v >= 0 && v <= 5 ? v : undefined);
const icon = (v) => (RUBRIC_ICONS.includes(v) ? v : undefined);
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
  const sets = [], vals = [Number(req.params.id)];
  if ('name' in b) { const v = cleanName(b.name); if (!v || v.length > 40) return bad(res); vals.push(v); sets.push(`name=$${vals.length}`); }
  if ('icon' in b) { const v = icon(b.icon); if (v === undefined) return bad(res); vals.push(v); sets.push(`icon=$${vals.length}`); }
  if ('tone' in b) { const v = tone(b.tone); if (v === undefined) return bad(res); vals.push(v); sets.push(`tone=$${vals.length}`); }
  if (!sets.length) return bad(res);
  const r = await q(`UPDATE rubrics SET ${sets.join(',')} WHERE id=$1 RETURNING id, name, icon, tone, position`, vals);
  r[0] ? res.json(r[0]) : res.status(404).json({ error: 'Nicht gefunden.' });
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

// ---------- Karten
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
        [cid, ...keys.map((k) => f[k])]
      );
    }
    if (personIds) await setLinks(client, cid, 'card_people', 'person_id', personIds);
    if (before.kind === 'task') {
      if ('status' in f && f.status !== before.status) await addHistory(client, cid, `Stand: ${f.status[0].toUpperCase()}${f.status.slice(1)}`);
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
    [ids, ...keys.map((k) => f[k])]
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

// ---------- Kommentare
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

// ---------- Anhänge
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomBytes(24).toString('hex')),
  }),
  limits: { fileSize: 25 * 1024 * 1024, files: 10 },
});
const SAFE_INLINE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const cleanFilename = (n) => Buffer.from(n, 'latin1').toString('utf8').replace(/[\x00-\x1f\\/]/g, '_').slice(0, 200) || 'Datei';

app.post('/api/cards/:id/attachments', upload.array('files', 10), wrap(async (req, res) => {
  const cid = Number(req.params.id);
  const exists = await q('SELECT 1 FROM cards WHERE id=$1', [cid]);
  if (!exists.length) {
    for (const f of req.files || []) fs.promises.unlink(f.path).catch(() => {});
    return res.status(404).json({ error: 'Nicht gefunden.' });
  }
  const out = [];
  for (const f of req.files || []) {
    const mime = SAFE_INLINE.has(f.mimetype) ? f.mimetype : 'application/octet-stream';
    const r = await q(
      'INSERT INTO attachments(card_id, filename, stored_name, mime, size) VALUES ($1,$2,$3,$4,$5) RETURNING id, filename, mime, size, created_at',
      [cid, cleanFilename(f.originalname), f.filename, mime, f.size]
    );
    out.push(r[0]);
  }
  res.status(201).json(out);
}));

app.get('/api/attachments/:id', wrap(async (req, res) => {
  const r = (await q('SELECT filename, stored_name, mime FROM attachments WHERE id=$1', [Number(req.params.id)]))[0];
  if (!r) return res.status(404).json({ error: 'Nicht gefunden.' });
  const inline = SAFE_INLINE.has(r.mime) && req.query.inline === '1';
  res.setHeader('Content-Type', r.mime);
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(r.filename)}`);
  if (inline) res.setHeader('Cache-Control', 'private, max-age=86400'); // Anhänge ändern sich nie: Bilder im Browser merken, Vorschauen laden dann sofort
  res.sendFile(path.join(UPLOAD_DIR, r.stored_name), (e) => { if (e && !res.headersSent) res.status(404).json({ error: 'Datei fehlt.' }); });
}));

// E-Mail-Dateien (.eml) lesbar machen: Kopf, Text und Namen der Anhänge. Das HTML wird im Browser bereinigt.
app.get('/api/attachments/:id/eml', wrap(async (req, res) => {
  const r = (await q('SELECT filename, stored_name FROM attachments WHERE id=$1', [Number(req.params.id)]))[0];
  if (!r) return res.status(404).json({ error: 'Nicht gefunden.' });
  if (!/\.eml$/i.test(r.filename)) return res.status(400).json({ error: 'Keine E-Mail-Datei.' });
  let m;
  try { m = await simpleParser(await fs.promises.readFile(path.join(UPLOAD_DIR, r.stored_name)), { skipImageLinks: true }); }
  catch { return res.status(422).json({ error: 'Die E-Mail konnte nicht gelesen werden.' }); }
  const addr = (a) => (a ? [].concat(a).flatMap((x) => x.value || []).map((v) => (v.name ? `${v.name} <${v.address || ''}>` : v.address || '')).filter(Boolean) : []);
  res.json({
    subject: m.subject || '', from: addr(m.from), to: addr(m.to), cc: addr(m.cc),
    date: m.date ? m.date.toISOString() : null,
    html: typeof m.html === 'string' ? m.html.slice(0, 500000) : '', text: (m.text || '').slice(0, 200000),
    attachments: (m.attachments || []).filter((a) => !a.related).map((a) => ({ filename: a.filename || 'Anhang', size: a.size || 0 })),
  });
}));

app.delete('/api/attachments/:id', wrap(async (req, res) => {
  const r = (await q('DELETE FROM attachments WHERE id=$1 RETURNING stored_name', [Number(req.params.id)]))[0];
  if (r) fs.promises.unlink(path.join(UPLOAD_DIR, r.stored_name)).catch(() => {});
  res.json({ ok: true });
}));

// ---------- Einstellungen: E-Mail-Vorlage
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
  const okText = (v) => typeof v === 'string' && v.trim() && v.length <= 5000;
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

// ---------- Teilaufgaben (Schritte): der nächste Schritt ist erst dran, wenn der vorherige erledigt ist
const stepTitle = (v) => (typeof v === 'string' && v.trim() && v.trim().length <= 500 ? v.trim() : undefined);
async function namesOf(client, ids) {
  if (!ids.length) return '';
  return (await client.query('SELECT name FROM people WHERE id = ANY($1::int[]) ORDER BY name', [ids])).rows.map((r) => r.name).join(', ');
}
async function stepRow(client, id_) {
  const r = (await client.query('SELECT s.*, COALESCE((SELECT json_agg(person_id) FROM subtask_people WHERE subtask_id=s.id), \'[]\'::json) AS person_ids FROM subtasks s WHERE s.id=$1', [id_])).rows[0];
  return r || null;
}

app.post('/api/cards/:id/subtasks', wrap(async (req, res) => {
  const cid = Number(req.params.id);
  const title = stepTitle(req.body?.title);
  const personIds = idList(req.body?.person_ids) || [];
  if (!title) return bad(res, 'Titel fehlt.');
  const card = (await q('SELECT id, kind FROM cards WHERE id=$1', [cid]))[0];
  if (!card || card.kind !== 'task') return res.status(404).json({ error: 'Aufgabe nicht gefunden.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const pos = (await client.query('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM subtasks WHERE card_id=$1', [cid])).rows[0].p;
    const sid = (await client.query('INSERT INTO subtasks(card_id, position, title) VALUES ($1,$2,$3) RETURNING id', [cid, pos, title])).rows[0].id;
    if (personIds.length) await client.query('INSERT INTO subtask_people(subtask_id, person_id) SELECT $1, unnest($2::int[])', [sid, personIds]);
    await addHistory(client, cid, `Schritt „${title}“ hinzugefügt${personIds.length ? ` (${await namesOf(client, personIds)})` : ''}`);
    await client.query('UPDATE cards SET updated_at=now() WHERE id=$1', [cid]);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
  res.status(201).json(await cardById(cid));
}));

app.patch('/api/subtasks/:id', wrap(async (req, res) => {
  const sid = Number(req.params.id);
  const step = (await q('SELECT * FROM subtasks WHERE id=$1', [sid]))[0];
  if (!step) return res.status(404).json({ error: 'Schritt nicht gefunden.' });
  const b = req.body || {};
  const title = b.title === undefined ? undefined : stepTitle(b.title);
  const personIds = idList(b.person_ids);
  if (b.title !== undefined && !title) return bad(res);
  if (b.done !== undefined && typeof b.done !== 'boolean') return bad(res);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (title !== undefined) await client.query('UPDATE subtasks SET title=$2 WHERE id=$1', [sid, title]);
    if (personIds) {
      await client.query('DELETE FROM subtask_people WHERE subtask_id=$1', [sid]);
      if (personIds.length) await client.query('INSERT INTO subtask_people(subtask_id, person_id) SELECT $1, unnest($2::int[])', [sid, personIds]);
    }
    if (b.done === true && !step.done) {
      const open = (await client.query('SELECT count(*)::int AS n FROM subtasks WHERE card_id=$1 AND position < $2 AND NOT done', [step.card_id, step.position])).rows[0].n;
      if (open > 0) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'Erst die vorherigen Schritte erledigen.' }); }
      await client.query('UPDATE subtasks SET done=true, done_on=CURRENT_DATE WHERE id=$1', [sid]);
      const who = (await client.query('SELECT person_id FROM subtask_people WHERE subtask_id=$1', [sid])).rows.map((r) => r.person_id);
      await addHistory(client, step.card_id, `Schritt „${title ?? step.title}“ erledigt${who.length ? ` (${await namesOf(client, who)})` : ''}`);
      // War das der letzte Schritt, ist die Aufgabe damit erledigt
      const left = (await client.query('SELECT count(*)::int AS n FROM subtasks WHERE card_id=$1 AND NOT done', [step.card_id])).rows[0].n;
      if (left === 0) {
        const done = await client.query("UPDATE cards SET archived=true, status='erledigt', done_on=CURRENT_DATE WHERE id=$1 AND NOT archived", [step.card_id]);
        if (done.rowCount) await addHistory(client, step.card_id, 'Alle Schritte erledigt, Aufgabe abgeschlossen');
      }
    } else if (b.done === false && step.done) {
      // Wieder öffnen betrifft auch alle späteren Schritte, sonst wäre die Reihenfolge gebrochen
      await client.query('UPDATE subtasks SET done=false, done_on=NULL WHERE card_id=$1 AND position >= $2', [step.card_id, step.position]);
      await addHistory(client, step.card_id, `Schritt „${title ?? step.title}“ wieder geöffnet`);
      // War die Aufgabe durch die Schritte abgeschlossen, ist sie damit wieder offen
      const back = await client.query("UPDATE cards SET archived=false, status='offen', done_on=NULL WHERE id=$1 AND archived AND kind='task'", [step.card_id]);
      if (back.rowCount) await addHistory(client, step.card_id, 'Aufgabe wieder geöffnet');
    }
    await client.query('UPDATE cards SET updated_at=now() WHERE id=$1', [step.card_id]);
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }
  res.json(await cardById(step.card_id));
}));

app.delete('/api/subtasks/:id', wrap(async (req, res) => {
  const step = (await q('DELETE FROM subtasks WHERE id=$1 RETURNING card_id, title', [Number(req.params.id)]))[0];
  if (!step) return res.status(404).json({ error: 'Schritt nicht gefunden.' });
  await q("INSERT INTO comments(card_id, kind, text) VALUES ($1,'history',$2)", [step.card_id, `Schritt „${step.title}“ entfernt`]);
  res.json(await cardById(step.card_id));
}));

app.put('/api/cards/:id/subtasks/order', wrap(async (req, res) => {
  const cid = Number(req.params.id);
  const ids = idList(req.body?.ids);
  if (!ids) return bad(res);
  const rows = await q('SELECT id, done FROM subtasks WHERE card_id=$1 ORDER BY position, id', [cid]);
  if (rows.length !== ids.length || !rows.every((r) => ids.includes(r.id))) return bad(res);
  const doneSet = new Set(rows.filter((r) => r.done).map((r) => r.id));
  const firstOpen = ids.findIndex((i) => !doneSet.has(i));
  if (firstOpen !== -1 && ids.slice(firstOpen).some((i) => doneSet.has(i))) return bad(res, 'Erledigte Schritte bleiben vorn.');
  await q('UPDATE subtasks s SET position = v.pos FROM (SELECT unnest($1::int[]) AS id, generate_subscripts($1::int[], 1) AS pos) v WHERE s.id = v.id AND s.card_id=$2', [ids, cid]);
  res.json(await cardById(cid));
}));

// ---------- Excel-Export der Aufgaben
app.get('/api/export/tasks.xlsx', wrap(async (req, res) => {
  const personId = req.query.person ? Number(req.query.person) : null;
  const projectId = req.query.project ? Number(req.query.project) : null;
  const split = req.query.split === '1';
  const rows = await q(
    `SELECT c.id, c.title, c.status, c.due_date, p.name AS project,
       COALESCE((SELECT json_agg(pe.name ORDER BY pe.name) FROM card_people cp JOIN people pe ON pe.id=cp.person_id WHERE cp.card_id=c.id), '[]'::json) AS who,
       COALESCE((SELECT json_agg(cp.person_id) FROM card_people cp WHERE cp.card_id=c.id), '[]'::json) AS who_ids
     FROM cards c LEFT JOIN projects p ON p.id=c.project_id
     WHERE c.kind='task' AND NOT c.archived
     ORDER BY c.due_date NULLS LAST, c.id`
  );
  const filtered = rows.filter((r) => (!personId || r.who_ids.includes(personId)) && (!projectId || true));
  const byProject = projectId ? (await q('SELECT id FROM cards WHERE kind=\'task\' AND project_id=$1', [projectId])).map((x) => x.id) : null;
  const list = filtered.filter((r) => !byProject || byProject.includes(r.id));

  const wb = new ExcelJS.Workbook();
  wb.creator = 'TheoTask';
  const stand = (s) => s[0].toUpperCase() + s.slice(1);
  const addSheet = (name, data) => {
    const ws = wb.addWorksheet(name.replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31) || 'Aufgaben', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = [
      { header: 'Projekt', key: 'project', width: 26 },
      { header: 'Aufgabe', key: 'title', width: 56 },
      { header: 'Zuständig', key: 'who', width: 28 },
      { header: 'Stand', key: 'status', width: 14 },
      { header: 'Wiedervorlage', key: 'due', width: 18, style: { numFmt: 'DD.MM.YYYY' } },
    ];
    for (const r of data) {
      ws.addRow({ project: r.project || '', title: r.title, who: r.who.join(', '), status: stand(r.status), due: r.due_date ? new Date(r.due_date + 'T12:00:00') : null });
    }
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    head.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0E6B73' } }; c.alignment = { vertical: 'middle' }; });
    head.height = 24;
    ws.eachRow((row, n) => { if (n > 1) row.alignment = { vertical: 'top', wrapText: true }; });
    ws.autoFilter = { from: 'A1', to: 'E1' };
    return ws;
  };
  addSheet('Alle', list);
  if (split && !personId) {
    const people = await q('SELECT id, name FROM people WHERE NOT archived ORDER BY lower(name)');
    for (const p of people) {
      const own = list.filter((r) => r.who_ids.includes(p.id));
      if (own.length) addSheet(p.name, own);
    }
  }
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="Aufgaben.xlsx"');
  await wb.xlsx.write(res);
  res.end();
}));

// ---------- Sicherung und Wiederherstellung (enthält alle Daten und Anhänge, aber keine Zugänge)
const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || './backups');
const TMP_DIR = path.join(UPLOAD_DIR, '.tmp');
fs.mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 });
fs.mkdirSync(TMP_DIR, { recursive: true, mode: 0o700 });
const importUpload = multer({ dest: TMP_DIR, limits: { fileSize: 2 * 1024 ** 3, files: 1, fields: 5 } });
let importing = false;

const backupStatus = async () => ({
  files: listBackups(BACKUP_DIR),
  last_export: (await q("SELECT value FROM settings WHERE key='last_export'"))[0]?.value?.at || null,
  counts: (await q(`SELECT
    (SELECT count(*)::int FROM cards) AS cards, (SELECT count(*)::int FROM people) AS people,
    (SELECT count(*)::int FROM projects) AS projects, (SELECT count(*)::int FROM attachments) AS attachments`))[0],
});

app.get('/api/backup/status', wrap(async (req, res) => res.json(await backupStatus())));

app.get('/api/backup/export', wrap(async (req, res) => {
  // octet-stream statt application/zip: Safari entpackt ZIP-Downloads sonst von selbst und die Sicherung wäre kaputt
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="theotask-sicherung-${new Date().toISOString().slice(0, 10)}.zip"`);
  await writeBackup(res, UPLOAD_DIR);
  await q("INSERT INTO settings(key, value) VALUES ('last_export', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ at: new Date().toISOString() })]);
}));

app.post('/api/backup/create', wrap(async (req, res) => {
  await createBackupFile(BACKUP_DIR, UPLOAD_DIR);
  res.status(201).json(await backupStatus());
}));

app.get('/api/backup/files/:name', wrap(async (req, res) => {
  if (!BACKUP_NAME.test(req.params.name)) return res.status(404).json({ error: 'Nicht gefunden.' });
  res.setHeader('Content-Type', 'application/octet-stream');
  res.download(path.join(BACKUP_DIR, req.params.name), req.params.name, (e) => { if (e && !res.headersSent) res.status(404).json({ error: 'Nicht gefunden.' }); });
}));

app.delete('/api/backup/files/:name', wrap(async (req, res) => {
  if (!BACKUP_NAME.test(req.params.name)) return res.status(404).json({ error: 'Nicht gefunden.' });
  fs.rmSync(path.join(BACKUP_DIR, req.params.name), { force: true });
  res.json(await backupStatus());
}));

// Ersetzt ALLE Daten. Vorher: Passwort-Abfrage und automatische Sicherheitskopie.
app.post('/api/backup/import', importUpload.single('file'), wrap(async (req, res) => {
  const tmp = req.file?.path;
  try {
    if (!tmp) return bad(res, 'Keine Datei gewählt.');
    const keys = [`import:${req.user.id}`];
    const wait = lockedFor(keys);
    if (wait > 0) return res.status(429).json({ error: 'Zu viele Versuche. Bitte später erneut.' });
    const [u] = await q('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
    if (!(await verifyPassword(String(req.body?.password || ''), u.password_hash))) {
      recordFail(keys);
      return res.status(403).json({ error: 'Passwort falsch.' });
    }
    recordSuccess(keys);
    if (importing) return res.status(409).json({ error: 'Es läuft schon ein Import.' });
    importing = true;
    try {
      const safety = await createBackupFile(BACKUP_DIR, UPLOAD_DIR, 'vor-import');
      const counts = await importBackup(tmp, UPLOAD_DIR);
      res.json({ ok: true, counts, safety_copy: safety });
    } finally {
      importing = false;
    }
  } finally {
    if (tmp) fs.rm(tmp, { force: true }, () => {});
  }
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Nicht gefunden.' }));

// ---------- Frontend (lokal aus einem Prozess; auf dem Server liefert nginx die Dateien aus)
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, {
    index: false, maxAge: '1h',
    // Service Worker und Manifest nie lange zwischenspeichern, sonst kommen Updates nicht an
    setHeaders: (res, file) => { if (/(sw\.js|manifest\.webmanifest)$/.test(file)) res.setHeader('Cache-Control', 'no-cache'); },
  }));
  app.get('*', (req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

// ---------- Fehler: keine Details nach außen
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === '23505') return res.status(409).json({ error: 'Gibt es schon.' });
  if (err.code === '23503') return res.status(400).json({ error: 'Verweis ungültig.' });
  if (err instanceof multer.MulterError) return res.status(413).json({ error: 'Datei zu groß oder zu viele Dateien.' });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'Ungültige Anfrage.' });
  if (err.status === 400) return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Serverfehler.' });
});

await migrate();
cleanupSessions().catch(() => {});
setInterval(() => cleanupSessions().catch(() => {}), 3_600_000).unref();
app.listen(PORT, HOST, () => console.log(`TheoTask läuft auf http://${HOST}:${PORT}`));

// Automatische Tagessicherung: beim Start und stündlich prüfen, ob die letzte älter als 20 Stunden ist
async function autoBackupTick() {
  try {
    const last = listBackups(BACKUP_DIR).find((b) => b.kind === 'auto');
    if (!last || Date.now() - Date.parse(last.created) > 20 * 3600 * 1000) await createBackupFile(BACKUP_DIR, UPLOAD_DIR);
  } catch (e) {
    console.error('Automatische Sicherung fehlgeschlagen:', e.message);
  }
}
setTimeout(autoBackupTick, 20_000).unref();
setInterval(autoBackupTick, 3_600_000).unref();
