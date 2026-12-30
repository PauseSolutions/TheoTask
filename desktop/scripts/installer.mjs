// Packt build/app mit makensis zu dist/Cockpit-Setup-<Version>.exe (läuft auf Linux/macOS/Windows, wo makensis installiert ist)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const desk = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(fs.readFileSync(path.join(desk, 'package.json'), 'utf8'));
const out = path.join('dist', `Cockpit-Setup-${version}.exe`);
if (!fs.existsSync(path.join(desk, 'build', 'app', 'Cockpit.exe'))) throw new Error('build/app fehlt (erst node scripts/prepare.mjs)');
fs.mkdirSync(path.join(desk, 'dist'), { recursive: true });
execFileSync('makensis', ['-V2', `-DVERSION=${version}`, `-DOUT=${out}`, 'installer.nsi'], { cwd: desk, stdio: 'inherit' });
console.log('Fertig:', path.join(desk, out), (fs.statSync(path.join(desk, out)).size / 1048576).toFixed(0), 'MB');
