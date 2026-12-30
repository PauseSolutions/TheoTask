// Ganzer Ablauf des Launchers unter Linux mit einem Schein-Browser: Wartefenster, Weiterleitung auf Cockpit, sauberes Beenden nach dem Schließen
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { build } from 'esbuild';

const root = path.resolve(import.meta.dirname, '../..');
const desk = path.join(root, 'desktop');
const isRoot = process.getuid?.() === 0;
const ids = isRoot ? { uid: Number(execSync('id -u postgres')), gid: Number(execSync('id -g postgres')) } : {};
const pgBin = fs.readdirSync('/usr/lib/postgresql').sort().map((v) => `/usr/lib/postgresql/${v}/bin`).pop();

// Aufbau wie im Installer
const app = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-app-'));
fs.copyFileSync(path.join(desk, 'launcher.cjs'), path.join(app, 'launcher.cjs'));
fs.mkdirSync(path.join(app, 'lib')); fs.copyFileSync(path.join(desk, 'lib/stack.cjs'), path.join(app, 'lib/stack.cjs'));
fs.mkdirSync(path.join(app, 'pg')); fs.symlinkSync(pgBin, path.join(app, 'pg/bin'));
await build({
  entryPoints: [path.join(root, 'backend/src/index.ts')], outfile: path.join(app, 'server/backend/src/server.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'error', external: ['pg-native'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
fs.copyFileSync(path.join(root, 'backend/src/schema.sql'), path.join(app, 'server/backend/src/schema.sql'));
fs.cpSync(path.join(root, 'frontend/dist'), path.join(app, 'server/frontend/dist'), { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-work-'));
const log = path.join(work, 'browser.log');
// Schein-Browser: ruft die übergebene Adresse auf (folgt der Weiterleitung), schreibt auf, was er sah, und „schließt“ sich
const browser = path.join(work, 'fakebrowser.mjs');
fs.writeFileSync(browser, `#!${process.execPath}
import fs from 'node:fs';
const url = process.argv.find((a) => a.startsWith('--app=')).slice(6);
const seen = { args: process.argv.slice(2), steps: [] };
for (let i = 0; i < 80; i++) {
  const r = await fetch(url, { redirect: 'manual' }).catch(() => null);
  if (r) { seen.steps.push(r.status); if (r.status === 302) { const t = r.headers.get('location'); const s = await (await fetch(t + '/api/auth/status')).json(); seen.target = t; seen.status = s; break; } }
  await new Promise((r) => setTimeout(r, 300));
}
fs.writeFileSync(${JSON.stringify(log)}, JSON.stringify(seen));
`);
fs.chmodSync(browser, 0o755);
execSync(`chmod -R a+rwX ${app} ${work}`);
after(() => { fs.rmSync(app, { recursive: true, force: true }); fs.rmSync(work, { recursive: true, force: true }); });

test('Launcher: Fenster öffnet sich sofort, leitet auf Cockpit um, beendet nach dem Schließen Server und Datenbank', async () => {
  const dataDir = path.join(work, 'data');
  const p = spawn(process.execPath, [path.join(app, 'launcher.cjs')], { ...ids, env: { PATH: process.env.PATH, COCKPIT_BROWSER: browser, COCKPIT_DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  const code = await new Promise((resolve) => p.on('exit', resolve));
  assert.equal(code, 0, out);
  const seen = JSON.parse(fs.readFileSync(log, 'utf8'));
  assert.ok(seen.args.some((a) => a.startsWith('--user-data-dir=')), 'eigenes Browserprofil');
  assert.ok(seen.args.includes('--no-first-run'));
  assert.equal(seen.steps.at(-1), 302, 'Wartefenster leitet am Ende weiter');
  assert.equal(seen.status.hasUsers, false, 'Cockpit startet leer');
  // Nach dem Beenden läuft nichts mehr: Port des Servers und der Datenbank sind zu, keine Reste
  const dead = await fetch(`${seen.target}/api/auth/status`).then(() => false, () => true);
  assert.equal(dead, true, 'Server ist beendet');
  assert.ok(!fs.existsSync(path.join(dataDir, 'run.json')), 'run.json aufgeräumt');
  assert.ok(!fs.existsSync(path.join(dataDir, 'db', 'postmaster.pid')), 'Datenbank sauber gestoppt');
});
