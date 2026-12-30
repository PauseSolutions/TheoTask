// Prüft den Start der eigenen Datenbank und des Servers wirklich (auf Linux mit dem System-PostgreSQL; unter Windows nimmt der Installer dieselben Schritte)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import net from 'node:net';
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { startStack } = require('../lib/stack.cjs');

const root = path.resolve(import.meta.dirname, '../..');
const pgBin = fs.readdirSync('/usr/lib/postgresql').sort().map((v) => `/usr/lib/postgresql/${v}/bin`).pop();
const isRoot = process.getuid?.() === 0;
let uid, gid;
if (isRoot) { uid = Number(execSync('id -u postgres').toString()); gid = Number(execSync('id -g postgres').toString()); }
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-stack-'));
if (isRoot) { fs.chmodSync(dataDir, 0o777); }
const spawnOpts = isRoot ? { uid, gid } : {};
// Der Server wird wie im Installer als EINE gebündelte Datei gestartet (gleicher Aufbau: server/backend/src/server.mjs und server/frontend/dist)
const serverDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-server-'));
await build({
  entryPoints: [path.join(root, 'backend/src/index.ts')], outfile: path.join(serverDir, 'backend/src/server.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'error', external: ['pg-native'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
fs.copyFileSync(path.join(root, 'backend/src/schema.sql'), path.join(serverDir, 'backend/src/schema.sql'));
fs.cpSync(path.join(root, 'frontend/dist'), path.join(serverDir, 'frontend/dist'), { recursive: true });
execSync(`chmod -R a+rX ${serverDir}`);

let stack;
after(async () => { await stack?.stop(); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(serverDir, { recursive: true, force: true }); });

test('Datenbank und Server starten, Cockpit meldet sich leer und ohne Zugang', async () => {
  stack = await startStack({ pgBin, nodeBin: process.execPath, serverDir, dataDir, spawnOpts });
  const status = await (await fetch(`${stack.url}/api/auth/status`)).json();
  assert.equal(status.hasUsers, false, 'startet leer, es gibt keinen Standard-Zugang');
  const page = await fetch(stack.url);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<div id="root">/);
});

test('Nur lokal erreichbar: über die Netzwerkadresse des Rechners kommt niemand heran', async (t) => {
  const ext = Object.values(os.networkInterfaces()).flat().find((a) => a && a.family === 'IPv4' && !a.internal);
  if (!ext) return t.skip('keine Netzwerkadresse vorhanden');
  const ok = await new Promise((resolve) => { const s = net.connect({ host: ext.address, port: stack.port, timeout: 2000 }, () => { s.destroy(); resolve(true); }); s.on('error', () => resolve(false)); s.on('timeout', () => { s.destroy(); resolve(false); }); });
  assert.equal(ok, false, `Cockpit darf über ${ext.address} nicht erreichbar sein`);
  const local = await new Promise((resolve) => { const s = net.connect({ host: '127.0.0.1', port: stack.port }, () => { s.destroy(); resolve(true); }); s.on('error', () => resolve(false)); });
  assert.equal(local, true);
});

test('Zugangsdaten der Datenbank liegen im Benutzerordner und sind nicht leer', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(dataDir, 'stack.json'), 'utf8'));
  assert.ok(cfg.dbPassword.length >= 32);
  assert.ok(!fs.existsSync(path.join(dataDir, '.pw')), 'Passwortdatei von initdb ist wieder weg');
});

test('Zweiter Start nach dem Beenden: Daten bleiben, kein neues Einrichten', async () => {
  const before = fs.readFileSync(path.join(dataDir, 'db', 'PG_VERSION'), 'utf8');
  await stack.stop();
  stack = await startStack({ pgBin, nodeBin: process.execPath, serverDir, dataDir, spawnOpts });
  assert.equal(fs.readFileSync(path.join(dataDir, 'db', 'PG_VERSION'), 'utf8'), before);
  assert.equal((await fetch(`${stack.url}/api/auth/status`)).status, 200);
});

test('Der gebündelte Server liefert die Oberfläche und die Schnittstelle (Anmeldung ist Pflicht)', async () => {
  assert.equal((await fetch(`${stack.url}/api/cards`)).status, 401);
  assert.equal((await fetch(`${stack.url}/api/bootstrap`)).status, 401);
});
