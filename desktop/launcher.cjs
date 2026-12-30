// Startet Cockpit unter Windows: Datenbank und Server im Hintergrund, die Oberfläche in einem eigenen Fenster von Microsoft Edge
// (App-Modus, ohne Adressleiste). Wird das Fenster geschlossen, werden Server und Datenbank sauber beendet.
// Läuft mit Cockpit.exe, einer Kopie von node.exe ohne Konsolenfenster (siehe scripts/prepare.mjs).
'use strict';
const { spawn, execFile } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { startStack, freePort } = require('./lib/stack.cjs');

const root = __dirname;
const env = process.env;
const dataDir = env.COCKPIT_DATA_DIR || path.join(env.APPDATA || path.join(env.USERPROFILE || '.', 'AppData', 'Roaming'), 'Cockpit', 'data');
const runFile = path.join(dataDir, 'run.json');

const EDGE_PATHS = () => [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA]
  .filter(Boolean).flatMap((b) => [path.join(b, 'Microsoft', 'Edge', 'Application', 'msedge.exe'), path.join(b, 'Google', 'Chrome', 'Application', 'chrome.exe')]);
const findBrowser = () => env.COCKPIT_BROWSER || EDGE_PATHS().find((p) => fs.existsSync(p));

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const get = (port, p) => new Promise((resolve) => {
  const r = http.get({ host: '127.0.0.1', port, path: p, timeout: 1500 }, (res) => { res.resume(); resolve(res.statusCode); });
  r.on('error', () => resolve(0)); r.on('timeout', () => { r.destroy(); resolve(0); });
});

function message(text) {
  // Meldung ohne Konsole: kleines Windows-Fenster über PowerShell
  const ps = `Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.MessageBox]::Show($env:COCKPIT_MSG, 'Cockpit', 'OK', 'Error')`;
  return new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { env: { ...env, COCKPIT_MSG: text }, windowsHide: true }, () => resolve()));
}

// Wartefenster, das sofort erscheint, während Datenbank und Server hochfahren (beim allerersten Start dauert das einige Sekunden)
const page = (title, text, refresh) => `<!doctype html><html lang="de"><meta charset="utf-8">${refresh ? '<meta http-equiv="refresh" content="1">' : ''}<title>Cockpit</title>
<body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font-family:Segoe UI,sans-serif;background:#0E6B73;color:#fff;text-align:center;padding:24px;box-sizing:border-box">
<div style="font-size:38px;font-weight:800">Cockpit</div><div style="font-size:18px;opacity:.9">${title}</div><pre style="white-space:pre-wrap;font:14px Segoe UI,sans-serif;opacity:.85;max-width:640px">${text}</pre></body></html>`;

async function main() {
  fs.mkdirSync(dataDir, { recursive: true });
  const browser = findBrowser();
  if (!browser) { await message('Microsoft Edge wurde nicht gefunden. Cockpit braucht Edge (bei Windows 10 und 11 dabei) oder Google Chrome.'); return 1; }
  const profile = path.join(dataDir, '..', 'browser');
  const open = (url) => spawn(browser, [`--app=${url}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--window-size=1280,860', '--disable-background-mode', '--disable-features=StartupBoost'], { stdio: 'ignore' });

  // Läuft Cockpit schon? Dann nur ein weiteres Fenster dazu öffnen
  try {
    const run = JSON.parse(fs.readFileSync(runFile, 'utf8'));
    if (alive(run.pid) && await get(run.port, '/api/auth/status') === 200) { open(`http://127.0.0.1:${run.port}`).on('exit', () => {}); return 0; }
  } catch { /* nicht gestartet */ }

  // Wartefenster sofort anzeigen, während Datenbank und Server hochfahren (beim allerersten Start dauert das einige Sekunden).
  // Ist Cockpit bereit, leitet die Seite von selbst auf den echten Server um.
  let state = { title: 'Wird gestartet …', text: '', refresh: true, url: null };
  const splash = http.createServer((req, res) => {
    if (state.url) { res.writeHead(302, { Location: state.url, 'Cache-Control': 'no-store' }); return res.end(); }
    res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
    res.end(page(state.title, state.text, state.refresh));
  });
  const splashPort = await freePort();
  await new Promise((resolve, reject) => { splash.once('error', reject); splash.listen(splashPort, '127.0.0.1', resolve); });
  const win = open(`http://127.0.0.1:${splashPort}`);
  const closed = new Promise((resolve) => win.on('exit', resolve));

  let stack;
  try {
    stack = await startStack({ pgBin: path.join(root, 'pg', 'bin'), nodeBin: process.execPath, serverDir: path.join(root, 'server'), dataDir });
  } catch (e) {
    state = { title: 'Cockpit konnte nicht starten', text: `${String(e.message).replace(/</g, '&lt;')}\n\nDaten und Protokoll: ${dataDir}`, refresh: false, url: null };
    await closed; splash.close();
    return 1;
  }
  const port = stack.port;
  state.url = stack.url;
  fs.writeFileSync(runFile, JSON.stringify({ pid: process.pid, port }));
  await closed; // das Fenster wurde geschlossen
  splash.close();
  fs.rmSync(runFile, { force: true });
  await stack.stop();
  return 0;
}

main().then((code) => process.exit(code), async (e) => { await message(`Cockpit konnte nicht starten:\n${e.message}`); process.exit(1); });
