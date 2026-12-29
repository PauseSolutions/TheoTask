// Baut den Ordner build/resources für den Installer: Cockpit-Server, Oberfläche, Node für Windows, PostgreSQL für Windows.
// Läuft auf dem Build-Rechner (Linux, macOS oder Windows mit unzip/tar). Heruntergeladenes wird in .cache geprüft und wiederverwendet.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const desk = path.resolve(here, '..');
const root = path.resolve(desk, '..');
const cache = path.join(desk, '.cache');
const out = path.join(desk, 'build', 'resources');

const NODE = { version: '22.24.0', file: 'node-v22.24.0-win-x64.zip', sha256: '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366' };
const PG = { version: '16.16.0', url: 'https://repo1.maven.org/maven2/io/zonky/test/postgres/embedded-postgres-binaries-windows-amd64/16.16.0/embedded-postgres-binaries-windows-amd64-16.16.0.jar' };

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

fs.mkdirSync(cache, { recursive: true });
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

// 1. Oberfläche
const dist = path.join(root, 'frontend', 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  sh('npm', ['ci', '--no-audit', '--no-fund'], { cwd: path.join(root, 'frontend') });
  sh('npm', ['run', 'build'], { cwd: path.join(root, 'frontend') });
}
fs.cpSync(dist, path.join(out, 'server', 'frontend', 'dist'), { recursive: true });

// 2. Server (nur TypeScript-Quellen und Pakete für den Betrieb, kein Test- und Entwicklungskram)
const be = path.join(out, 'server', 'backend');
fs.mkdirSync(be, { recursive: true });
fs.cpSync(path.join(root, 'backend', 'src'), path.join(be, 'src'), { recursive: true });
for (const f of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(root, 'backend', f), path.join(be, f));
sh('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund', '--ignore-scripts'], { cwd: be });

// 3. Node für Windows (Prüfsumme fest eingetragen)
const nodeZip = path.join(cache, NODE.file);
await download(`https://nodejs.org/dist/v${NODE.version}/${NODE.file}`, nodeZip);
if (sha(nodeZip) !== NODE.sha256) throw new Error('Node-Download: Prüfsumme stimmt nicht.');
const tmp = path.join(cache, 'node-x');
fs.rmSync(tmp, { recursive: true, force: true });
sh('unzip', ['-q', '-o', nodeZip, `${NODE.file.replace('.zip', '')}/node.exe`, '-d', tmp]);
fs.mkdirSync(path.join(out, 'node'), { recursive: true });
fs.copyFileSync(path.join(tmp, NODE.file.replace('.zip', ''), 'node.exe'), path.join(out, 'node', 'node.exe'));

// 4. PostgreSQL für Windows (fertige Programmdateien aus dem Maven-Archiv der Zonky-Bibliothek)
const jar = path.join(cache, `pg-${PG.version}.jar`);
await download(PG.url, jar);
const pgx = path.join(cache, 'pg-x');
fs.rmSync(pgx, { recursive: true, force: true });
fs.mkdirSync(pgx, { recursive: true });
sh('unzip', ['-q', '-o', jar, 'postgres-windows-x86_64.txz', '-d', pgx]);
const pgOut = path.join(out, 'pg');
fs.mkdirSync(pgOut, { recursive: true });
sh('tar', ['-xJf', path.join(pgx, 'postgres-windows-x86_64.txz'), '-C', pgOut]);
for (const need of ['bin/initdb.exe', 'bin/pg_ctl.exe', 'bin/postgres.exe']) if (!fs.existsSync(path.join(pgOut, need))) throw new Error(`PostgreSQL-Archiv unvollständig: ${need} fehlt`);
// Nicht gebraucht: Bibliotheken für Entwicklung und Oberflächen-Werkzeuge
fs.rmSync(path.join(pgOut, 'include'), { recursive: true, force: true });

// 5. Laufzeitbibliotheken von Visual C++ (PostgreSQL braucht sie; so muss auf dem Rechner nichts nachinstalliert werden).
//    Microsoft erlaubt die Weitergabe dieser DLLs mit der eigenen Anwendung (App-local deployment).
const vcrt = path.join(cache, 'msvc_runtime.whl');
await download(VCRT.url, vcrt);
if (sha(vcrt) !== VCRT.sha256) throw new Error('Laufzeitbibliotheken: Prüfsumme stimmt nicht.');
const vcx = path.join(cache, 'vcrt-x');
fs.rmSync(vcx, { recursive: true, force: true });
sh('unzip', ['-q', '-o', vcrt, `${VCRT.dir}*`, '-d', vcx]);
for (const dll of ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll']) fs.copyFileSync(path.join(vcx, VCRT.dir, dll), path.join(pgOut, 'bin', dll));

console.log('Bereit:', out);
