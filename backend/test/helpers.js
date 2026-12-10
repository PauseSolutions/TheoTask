// Gemeinsame Hilfen für die Tests: eine frische Wegwerf-Datenbank, ein echter Server-Prozess, ein kleiner HTTP-Client.
// Gebraucht wird nur ein erreichbarer PostgreSQL-Server, in dem DATABASE_URL (oder der Standard) Datenbanken anlegen darf.
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TEST_USER = 'tester';
export const TEST_PASSWORD = 'test-passwort-123';

const adminUrl = () => process.env.DATABASE_URL || 'postgres://theotask@127.0.0.1:5432/theotask';

async function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
    s.on('error', reject);
  });
}

export async function createDatabase() {
  const name = `theotask_test_${crypto.randomBytes(5).toString('hex')}`;
  const admin = new pg.Client({ connectionString: adminUrl() });
  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name}"`);
  } catch (e) {
    const hint = /ECONNREFUSED|ENOTFOUND|timeout/i.test(e.message)
      ? 'Der PostgreSQL-Server ist nicht erreichbar. Lokal starten mit scripts/dev-db.sh start, oder DATABASE_URL setzen.'
      : 'Der Datenbank-Benutzer braucht das Recht CREATEDB (ALTER ROLE <name> CREATEDB), siehe CLAUDE.md.';
    throw new Error(`Test-Datenbank kann nicht angelegt werden: ${e.message}. ${hint}`);
  } finally { await admin.end().catch(() => {}); }
  const u = new URL(adminUrl());
  u.pathname = `/${name}`;
  return { name, url: u.toString() };
}

export async function dropDatabase(name) {
  const admin = new pg.Client({ connectionString: adminUrl() });
  try { await admin.connect(); await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`); } finally { await admin.end().catch(() => {}); }
}

function cli(dbUrl, args) {
  const r = spawnSync(process.execPath, ['src/cli.js', ...args], { cwd: ROOT, env: { ...process.env, DATABASE_URL: dbUrl, THEOTASK_PASSWORD: TEST_PASSWORD }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`cli ${args.join(' ')} fehlgeschlagen: ${r.stderr || r.stdout}`);
}

// Startet den Server gegen eine (neue oder gegebene) Datenbank. stop() beendet ihn und löscht die Wegwerf-Daten.
export async function startApp({ db, env = {} } = {}) {
  const own = !db;
  const database = db || await createDatabase();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'theotask-test-'));
  if (own) cli(database.url, ['create-user', TEST_USER]);
  const port = await freePort();
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: database.url, PORT: String(port), HOST: '127.0.0.1', COOKIE_SECURE: '0', UPLOAD_DIR: path.join(tmp, 'uploads'), BACKUP_DIR: path.join(tmp, 'backups'), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  const t0 = Date.now();
  for (;;) {
    if (child.exitCode !== null) throw new Error(`Server beendet sich beim Start:\n${log}`);
    try { const r = await fetch(`${base}/api/auth/status`); if (r.ok) break; } catch { /* noch nicht bereit */ }
    if (Date.now() - t0 > 30000) { child.kill(); throw new Error(`Server startet nicht:\n${log}`); }
    await new Promise((r) => setTimeout(r, 150));
  }
  return {
    base, db: database,
    async stop() {
      child.kill('SIGTERM');
      await new Promise((r) => { if (child.exitCode !== null) r(); else child.once('exit', r); });
      if (own) await dropDatabase(database.name).catch(() => {});
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}

// Kleiner HTTP-Client mit Cookie und dem Pflicht-Header gegen CSRF
export function client(base) {
  let cookie = '';
  async function call(method, url, body, { headers = {}, noCsrf = false } = {}) {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const h = { ...(noCsrf ? {} : { 'X-Requested-With': 'theotask' }), ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers };
    const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : isForm || (typeof body === 'string' && headers['Content-Type']) ? body : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const buf = Buffer.from(await r.arrayBuffer());
    let json = null;
    try { json = JSON.parse(buf.toString('utf8')); } catch { /* keine JSON-Antwort */ }
    return { status: r.status, json, buf, headers: r.headers, setCookie: sc };
  }
  return {
    call,
    get: (u, o) => call('GET', u, undefined, o),
    post: (u, b, o) => call('POST', u, b ?? {}, o),
    put: (u, b, o) => call('PUT', u, b ?? {}, o),
    patch: (u, b, o) => call('PATCH', u, b ?? {}, o),
    del: (u, o) => call('DELETE', u, undefined, o),
    login: (username = TEST_USER, password = TEST_PASSWORD) => call('POST', '/api/auth/login', { username, password }),
    forget: () => { cookie = ''; },
  };
}

export const iso = (d = new Date()) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
export const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
