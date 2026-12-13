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

// Antworten der Schnittstelle in Tests: bewusst nicht streng typisiert, die Tests prüfen den Inhalt selbst
export type Json = any;
export interface Database { name: string; url: string }
export interface App { base: string; db: Database; stop: () => Promise<void> }
export interface CallOptions { headers?: Record<string, string>; noCsrf?: boolean }
export interface Reply { status: number; json: Json; buf: Buffer; headers: Headers; setCookie: string | null }
export type Client = ReturnType<typeof client>;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TEST_USER = 'tester';
export const TEST_PASSWORD = 'test-passwort-123';

const adminUrl = () => process.env.DATABASE_URL || 'postgres://theotask@127.0.0.1:5432/theotask';

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address() as net.AddressInfo; s.close(() => resolve(port)); });
    s.on('error', reject);
  });
}

export async function createDatabase(): Promise<Database> {
  const name = `theotask_test_${crypto.randomBytes(5).toString('hex')}`;
  const admin = new pg.Client({ connectionString: adminUrl() });
  try {
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name}"`);
  } catch (err) {
    const e = err as Error;
    const hint = /ECONNREFUSED|ENOTFOUND|timeout/i.test(e.message)
      ? 'Der PostgreSQL-Server ist nicht erreichbar. Lokal starten mit scripts/dev-db.sh start, oder DATABASE_URL setzen.'
      : 'Der Datenbank-Benutzer braucht das Recht CREATEDB (ALTER ROLE <name> CREATEDB), siehe CLAUDE.md.';
    throw new Error(`Test-Datenbank kann nicht angelegt werden: ${e.message}. ${hint}`);
  } finally { await admin.end().catch(() => {}); }
  const u = new URL(adminUrl());
  u.pathname = `/${name}`;
  return { name, url: u.toString() };
}

export async function dropDatabase(name: string): Promise<void> {
  const admin = new pg.Client({ connectionString: adminUrl() });
  try { await admin.connect(); await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`); } finally { await admin.end().catch(() => {}); }
}

function cli(dbUrl: string, args: string[]): void {
  const r = spawnSync(process.execPath, ['src/cli.ts', ...args], { cwd: ROOT, env: { ...process.env, DATABASE_URL: dbUrl, THEOTASK_PASSWORD: TEST_PASSWORD }, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`cli ${args.join(' ')} fehlgeschlagen: ${r.stderr || r.stdout}`);
}

// Startet den Server gegen eine (neue oder gegebene) Datenbank. stop() beendet ihn und löscht die Wegwerf-Daten.
export async function startApp({ db, env = {} }: { db?: Database; env?: Record<string, string> } = {}): Promise<App> {
  const own = !db;
  const database = db || await createDatabase();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'theotask-test-'));
  if (own) cli(database.url, ['create-user', TEST_USER]);
  const port = await freePort();
  const child = spawn(process.execPath, ['src/index.ts'], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL: database.url, PORT: String(port), HOST: '127.0.0.1', COOKIE_SECURE: '0', UPLOAD_DIR: path.join(tmp, 'uploads'), BACKUP_DIR: path.join(tmp, 'backups'), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d: Buffer) => { log += d; });
  child.stderr.on('data', (d: Buffer) => { log += d; });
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
      await new Promise<void>((r) => { if (child.exitCode !== null) r(); else child.once('exit', () => r()); });
      if (own) await dropDatabase(database.name).catch(() => {});
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}

// Kleiner HTTP-Client mit Cookie und dem Pflicht-Header gegen CSRF
export function client(base: string) {
  let cookie = '';
  async function call(method: string, url: string, body?: unknown, { headers = {}, noCsrf = false }: CallOptions = {}): Promise<Reply> {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const h: Record<string, string> = { ...(noCsrf ? {} : { 'X-Requested-With': 'theotask' }), ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers };
    const r = await fetch(base + url, { method, headers: h, body: body === undefined ? undefined : isForm || (typeof body === 'string' && headers['Content-Type']) ? (body as BodyInit) : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0] ?? '';
    const buf = Buffer.from(await r.arrayBuffer());
    let json: Json = null;
    try { json = JSON.parse(buf.toString('utf8')); } catch { /* keine JSON-Antwort */ }
    return { status: r.status, json, buf, headers: r.headers, setCookie: sc };
  }
  return {
    call,
    get: (u: string, o?: CallOptions) => call('GET', u, undefined, o),
    post: (u: string, b?: unknown, o?: CallOptions) => call('POST', u, b ?? {}, o),
    put: (u: string, b?: unknown, o?: CallOptions) => call('PUT', u, b ?? {}, o),
    patch: (u: string, b?: unknown, o?: CallOptions) => call('PATCH', u, b ?? {}, o),
    del: (u: string, o?: CallOptions) => call('DELETE', u, undefined, o),
    login: (username: string = TEST_USER, password: string = TEST_PASSWORD) => call('POST', '/api/auth/login', { username, password }),
    forget: () => { cookie = ''; },
  };
}

export const iso = (d: Date = new Date()): string => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
export const addDays = (n: number): string => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
