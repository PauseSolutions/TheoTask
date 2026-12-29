// Cockpit für Windows: öffnet ein eigenes Fenster und startet dafür Datenbank und Server auf diesem Rechner.
'use strict';
const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const path = require('node:path');
const { startStack } = require('./lib/stack.cjs');

const res = app.isPackaged ? process.resourcesPath : path.join(__dirname, 'build', 'resources');
let stack = null;
let win = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const splash = (text) => `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;font-family:Segoe UI,sans-serif;background:#0E6B73;color:#fff"><div style="font-size:34px;font-weight:800;letter-spacing:-.02em">Cockpit</div><div style="font-size:16px;opacity:.85">${text}</div></body>`)}`;

const inside = (url, origin) => { try { return new URL(url).origin === origin; } catch { return false; } };

function openMain(url) {
  const w = new BrowserWindow({
    width: 1280, height: 860, minWidth: 420, minHeight: 560, show: false, backgroundColor: '#F6F5F1', title: 'Cockpit', icon: path.join(__dirname, 'assets', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true },
  });
  // Links nach außen im Browser öffnen, im Fenster bleibt nur Cockpit selbst
  w.webContents.setWindowOpenHandler(({ url: u }) => { if (/^(https?|mailto):/i.test(u)) shell.openExternal(u); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (e, u) => { if (!inside(u, url)) { e.preventDefault(); if (/^(https?|mailto):/i.test(u)) shell.openExternal(u); } });
  w.once('ready-to-show', () => w.show());
  w.loadURL(url);
  return w;
}

async function boot() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Bearbeiten', submenu: [{ role: 'undo', label: 'Rückgängig' }, { role: 'redo', label: 'Wiederholen' }, { type: 'separator' }, { role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einfügen' }, { role: 'selectAll', label: 'Alles auswählen' }] },
    { label: 'Ansicht', submenu: [{ role: 'reload', label: 'Neu laden' }, { role: 'resetZoom', label: 'Zoom zurücksetzen' }, { role: 'zoomIn', label: 'Vergrößern' }, { role: 'zoomOut', label: 'Verkleinern' }, { role: 'togglefullscreen', label: 'Vollbild' }] },
  ]));
  const loading = new BrowserWindow({ width: 420, height: 260, frame: false, resizable: false, alwaysOnTop: true, backgroundColor: '#0E6B73', webPreferences: { sandbox: true } });
  loading.loadURL(splash('Wird gestartet …'));
  try {
    // Die COCKPIT_*-Werte gibt es nur für den automatischen Test unter Linux
    const env = process.env;
    stack = await startStack({
      pgBin: env.COCKPIT_PG_BIN || path.join(res, 'pg', 'bin'),
      nodeBin: env.COCKPIT_NODE_BIN || path.join(res, 'node', 'node.exe'),
      serverDir: env.COCKPIT_SERVER_DIR || path.join(res, 'server'),
      dataDir: env.COCKPIT_DATA_DIR || path.join(app.getPath('userData'), 'data'),
      spawnOpts: env.COCKPIT_TEST_UID ? { uid: Number(env.COCKPIT_TEST_UID), gid: Number(env.COCKPIT_TEST_GID) } : {},
    });
    win = openMain(stack.url);
    if (process.env.COCKPIT_SMOKE) {
      win.webContents.on('did-finish-load', async () => {
        const text = await win.webContents.executeJavaScript('document.body.innerText');
        console.log(`SMOKE ${JSON.stringify({ title: win.getTitle(), text: text.slice(0, 400) })}`);
        app.quit();
      });
    }
    win.on('closed', () => { win = null; });
    win.once('ready-to-show', () => loading.close());
  } catch (e) {
    loading.close();
    dialog.showErrorBox('Cockpit konnte nicht starten', `${e.message}\n\nDaten und Protokoll liegen in:\n${path.join(app.getPath('userData'), 'data')}`);
    app.exit(1);
  }
}

app.whenReady().then(boot);
app.on('window-all-closed', () => app.quit());
// Vor dem Beenden zuerst Server und Datenbank sauber stoppen, damit keine Daten verloren gehen
app.on('before-quit', (e) => {
  if (quitting || !stack) return;
  e.preventDefault(); quitting = true;
  stack.stop().finally(() => app.exit(0));
});
