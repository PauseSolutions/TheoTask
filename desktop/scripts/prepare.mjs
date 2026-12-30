// Baut den Ordner build/app für den Installer: Launcher, Cockpit-Server (als eine Datei), Oberfläche, Node für Windows, PostgreSQL für Windows.
// Läuft auf dem Build-Rechner (Linux/macOS/Windows mit unzip und tar). Heruntergeladenes wird in .cache geprüft und wiederverwendet.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const { toGui, dllRefs } = require('../lib/pe.cjs');
const desk = path.resolve(import.meta.dirname, '..');
const root = path.resolve(desk, '..');
const cache = path.join(desk, '.cache');
const out = path.join(desk, 'build', 'app');

const NODE = { version: '22.24.0', file: 'node-v22.24.0-win-x64.zip', sha256: '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366' };
const PG = { url: 'https://repo1.maven.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-windows-amd64/16.16.0/embedded-postgres-binaries-windows-amd64-16.16.0.jar' };
const VCRT = { url: 'https://files.pythonhosted.org/packages/98/33/be9ef68901200813fc174a06758b4ae48ca4eb58fa783280dd879d5fd048/msvc_runtime-14.51.36231-cp312-cp312-win_amd64.whl', sha256: '89f70d1a37bb64164cdb09d02dd82d6b1400e1310be2995b4ed5a9f23efe2222', dir: 'msvc_runtime-14.51.36231.data/data/Scripts/' };

const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });
const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
async function download(url, file) {
  if (fs.existsSync(file)) return;
  console.log('Lade', url);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}
const size = (dir) => { let n = 0, c = 0; for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) if (e.isFile()) { c++; n += fs.statSync(path.join(e.parentPath, e.name)).size; } return `${c} Dateien, ${(n / 1048576).toFixed(0)} MB`; };

fs.mkdirSync(cache, { recursive: true });
fs.rmSync(path.join(desk, 'build'), { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 1. Launcher
fs.copyFileSync(path.join(desk, 'launcher.cjs'), path.join(out, 'launcher.cjs'));
fs.mkdirSync(path.join(out, 'lib'));
fs.copyFileSync(path.join(desk, 'lib', 'stack.cjs'), path.join(out, 'lib', 'stack.cjs'));

// 2. Oberfläche
const dist = path.join(root, 'frontend', 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  sh('npm', ['ci', '--no-audit', '--no-fund'], { cwd: path.join(root, 'frontend') });
  sh('npm', ['run', 'build'], { cwd: path.join(root, 'frontend') });
}
fs.cpSync(dist, path.join(out, 'server', 'frontend', 'dist'), { recursive: true });

// 3. Server als EINE Datei. Braucht die Pakete des Servers zum Einbinden; auf einem frisch ausgecheckten Rechner sind sie noch nicht da.
if (!fs.existsSync(path.join(root, 'backend', 'node_modules', 'express'))) sh('npm', ['ci', '--no-audit', '--no-fund'], { cwd: path.join(root, 'backend') });
// Liegt dort, wo der Server die Oberfläche erwartet (../../frontend/dist).
await build({
  entryPoints: [path.join(root, 'backend', 'src', 'index.ts')],
  outfile: path.join(out, 'server', 'backend', 'src', 'server.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node22', minify: false, legalComments: 'none', logLevel: 'warning',
  external: ['pg-native'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});

fs.copyFileSync(path.join(root, 'backend', 'src', 'schema.sql'), path.join(out, 'server', 'backend', 'src', 'schema.sql')); // wird beim Start neben server.mjs gelesen

// 4. Node für Windows, ohne Konsolenfenster (Prüfsumme fest eingetragen)
const nodeZip = path.join(cache, NODE.file);
await download(`https://nodejs.org/dist/v${NODE.version}/${NODE.file}`, nodeZip);
if (sha(nodeZip) !== NODE.sha256) throw new Error('Node-Download: Prüfsumme stimmt nicht.');
const tmp = path.join(cache, 'node-x');
fs.rmSync(tmp, { recursive: true, force: true });
const inner = NODE.file.replace('.zip', '');
sh('unzip', ['-q', '-o', nodeZip, `${inner}/node.exe`, '-d', tmp]);
fs.writeFileSync(path.join(out, 'Cockpit.exe'), toGui(fs.readFileSync(path.join(tmp, inner, 'node.exe'))));

// 5. PostgreSQL für Windows
const jar = path.join(cache, 'pg.jar');
await download(PG.url, jar);
const pgx = path.join(cache, 'pg-x');
fs.rmSync(pgx, { recursive: true, force: true });
fs.mkdirSync(pgx, { recursive: true });
sh('unzip', ['-q', '-o', jar, 'postgres-windows-x86_64.txz', '-d', pgx]);
const pgOut = path.join(out, 'pg');
fs.mkdirSync(pgOut, { recursive: true });
sh('tar', ['-xJf', path.join(pgx, 'postgres-windows-x86_64.txz'), '-C', pgOut]);

// 6. Visual-C++-Laufzeit (PostgreSQL braucht sie; Weitergabe mit der eigenen Anwendung ist erlaubt)
const vcrt = path.join(cache, 'msvc_runtime.whl');
await download(VCRT.url, vcrt);
if (sha(vcrt) !== VCRT.sha256) throw new Error('Laufzeitbibliotheken: Prüfsumme stimmt nicht.');
const vcx = path.join(cache, 'vcrt-x');
fs.rmSync(vcx, { recursive: true, force: true });
sh('unzip', ['-q', '-o', vcrt, `${VCRT.dir}*`, '-d', vcx]);
for (const dll of ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll']) fs.copyFileSync(path.join(vcx, VCRT.dir, dll), path.join(pgOut, 'bin', dll));

// 7. PostgreSQL verschlanken: nur was initdb, pg_ctl und postgres wirklich brauchen
const bin = path.join(pgOut, 'bin');
const keepExe = ['initdb.exe', 'pg_ctl.exe', 'postgres.exe'];
for (const f of fs.readdirSync(bin)) if (f.endsWith('.exe') && !keepExe.includes(f)) fs.rmSync(path.join(bin, f));
// DLLs: erreichbar von den drei Programmen aus (und von den Modulen in lib/, die postgres bei Bedarf lädt)
const have = new Map(fs.readdirSync(bin).filter((f) => f.toLowerCase().endsWith('.dll')).map((f) => [f.toLowerCase(), f]));
const need = new Set();
const visit = (file) => { for (const ref of dllRefs(fs.readFileSync(file))) if (have.has(ref) && !need.has(ref)) { need.add(ref); visit(path.join(bin, have.get(ref))); } };
for (const f of keepExe) visit(path.join(bin, f));
for (const f of fs.readdirSync(path.join(pgOut, 'lib'))) if (f.endsWith('.dll')) visit(path.join(pgOut, 'lib', f));
for (const [lower, real] of have) if (!need.has(lower)) { fs.rmSync(path.join(bin, real)); console.log('Entfernt (ungenutzt):', real); }
// Meldungen in anderen Sprachen, Beispiel- und Entwicklungsdateien
for (const d of ['include', 'share/locale', 'share/doc']) fs.rmSync(path.join(pgOut, d), { recursive: true, force: true });
for (const f of fs.readdirSync(path.join(pgOut, 'share'))) if (f.endsWith('.sample')) fs.rmSync(path.join(pgOut, 'share', f));
// Erweiterungen: nur plpgsql wird bei initdb angelegt
const ext = path.join(pgOut, 'share', 'extension');
for (const f of fs.readdirSync(ext)) if (!f.startsWith('plpgsql')) fs.rmSync(path.join(ext, f));
for (const need2 of ['bin/initdb.exe', 'bin/pg_ctl.exe', 'bin/postgres.exe', 'share/postgres.bki', 'share/timezone', 'share/extension/plpgsql.control']) if (!fs.existsSync(path.join(pgOut, need2))) throw new Error(`PostgreSQL unvollständig: ${need2} fehlt`);

// 8. Symbol für Verknüpfungen
fs.copyFileSync(path.join(desk, 'assets', 'icon.ico'), path.join(out, 'Cockpit.ico'));

console.log('Bereit:', out, '–', size(out));
