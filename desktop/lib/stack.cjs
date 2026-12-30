// Startet und beendet, was Cockpit auf Windows braucht: eigene PostgreSQL-Datenbank (nur 127.0.0.1) und den Cockpit-Server.
// Alles in einem Ordner mit den Daten des Benutzers; nichts davon ist von außen erreichbar.
'use strict';
const { spawn, execFile } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const http = require('node:http');

const exe = (name) => (process.platform === 'win32' ? `${name}.exe` : name);

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

const run = (file, args, opts = {}) => new Promise((resolve, reject) => {
  execFile(file, args, { windowsHide: true, ...opts }, (err, stdout, stderr) => (err ? reject(new Error(`${path.basename(file)} ${args[0] || ''}: ${stderr || err.message}`)) : resolve(stdout)));
});

const waitFor = async (check, what, ms = 60_000) => {
  const t0 = Date.now();
  for (;;) {
    try { if (await check()) return; } catch { /* noch nicht bereit */ }
    if (Date.now() - t0 > ms) throw new Error(`${what} ist nicht rechtzeitig bereit geworden.`);
    await new Promise((r) => setTimeout(r, 250));
  }
};

const ping = (port) => new Promise((resolve) => {
  const req = http.get({ host: '127.0.0.1', port, path: '/api/auth/status', timeout: 2000 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
  req.on('error', () => resolve(false)); req.on('timeout', () => { req.destroy(); resolve(false); });
});

// opts: pgBin (Ordner mit initdb, pg_ctl), nodeBin (node.exe), serverDir (Ordner mit backend/ und frontend/dist), dataDir (Daten des Benutzers),
//       serverEntry (Startdatei im backend-Ordner),
//       spawnOpts (nur für Tests: z. B. uid/gid), log (Funktion)
async function startStack(opts) {
  const { pgBin, nodeBin, serverDir, dataDir, spawnOpts = {}, log = () => {}, serverEntry = 'src/server.mjs' } = opts;
  const pgData = path.join(dataDir, 'db');
  const cfgFile = path.join(dataDir, 'stack.json');
  fs.mkdirSync(dataDir, { recursive: true });

  // Zugangsdaten der Datenbank einmal erzeugen und beim Benutzer ablegen (Zufallspasswort, nur für diese Datenbank)
  let cfg = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : null;
  if (!cfg) { cfg = { dbPassword: crypto.randomBytes(24).toString('hex') }; fs.writeFileSync(cfgFile, JSON.stringify(cfg), { mode: 0o600 }); }

  if (!fs.existsSync(path.join(pgData, 'PG_VERSION'))) {
    log('Datenbank wird eingerichtet …');
    const pwFile = path.join(dataDir, '.pw');
    fs.writeFileSync(pwFile, cfg.dbPassword, { mode: 0o600 });
    if (spawnOpts.uid !== undefined) fs.chownSync(pwFile, spawnOpts.uid, spawnOpts.gid); // nur Tests: Datenbank läuft dort unter anderem Benutzer
    try {
      await run(path.join(pgBin, exe('initdb')), ['-D', pgData, '-U', 'cockpit', '--pwfile', pwFile, '-A', 'scram-sha-256', '-E', 'UTF8', '--locale=C'], spawnOpts);
    } finally { fs.rmSync(pwFile, { force: true }); }
  }

  const dbPort = await freePort();
  log('Datenbank startet …');
  // Aufräumen nach hartem Beenden: ein alter Prozess hinterlässt postmaster.pid, pg_ctl räumt das beim Start selbst auf
  await run(path.join(pgBin, exe('pg_ctl')), ['-D', pgData, '-l', path.join(dataDir, 'db.log'), '-o', `-c listen_addresses=127.0.0.1 -c port=${dbPort} -c unix_socket_directories=`, '-w', '-t', '60', 'start'], spawnOpts)
    .catch(async (e) => { // Falls aus Versehen noch eine alte Instanz läuft: stoppen und erneut starten
      await run(path.join(pgBin, exe('pg_ctl')), ['-D', pgData, '-m', 'immediate', 'stop'], spawnOpts).catch(() => {});
      throw e;
    });

  const appPort = await freePort();
  const uploads = path.join(dataDir, 'uploads');
  const backups = path.join(dataDir, 'backups');
  log('Cockpit startet …');
  const server = spawn(nodeBin, [serverEntry], {
    cwd: path.join(serverDir, 'backend'),
    env: {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP,
      DATABASE_URL: `postgres://cockpit:${cfg.dbPassword}@127.0.0.1:${dbPort}/postgres`,
      PORT: String(appPort), HOST: '127.0.0.1', COOKIE_SECURE: '0', UPLOAD_DIR: uploads, BACKUP_DIR: backups,
      NODE_ENV: 'production',
    },
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...spawnOpts,
  });
  const out = [];
  const keep = (d) => { out.push(String(d)); if (out.length > 50) out.shift(); };
  server.stdout.on('data', keep); server.stderr.on('data', keep);
  let exited = null;
  server.on('exit', (code) => { exited = code; });

  const stop = async () => {
    if (exited === null) {
      server.kill();
      await waitFor(() => exited !== null, 'Das Beenden des Servers', 5000).catch(() => server.kill('SIGKILL'));
    }
    await run(path.join(pgBin, exe('pg_ctl')), ['-D', pgData, '-m', 'fast', '-w', '-t', '30', 'stop'], spawnOpts).catch(() => {});
  };

  try {
    await waitFor(async () => exited !== null || ping(appPort), 'Cockpit');
    if (exited !== null) throw new Error(`Der Server wurde beendet (${exited}):\n${out.join('')}`);
  } catch (e) { await stop(); throw e; }
  return { url: `http://127.0.0.1:${appPort}`, port: appPort, stop, dataDir };
}

module.exports = { startStack, freePort, exe };
