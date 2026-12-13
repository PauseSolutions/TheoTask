// Einstellungen aus der Umgebung (siehe README: PORT, HOST, TRUST_PROXY, ALLOW_FROM, PUBLIC_HOST, UPLOAD_DIR, BACKUP_DIR)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PORT = Number(process.env.PORT || 3000);
export const HOST = process.env.HOST || '127.0.0.1'; // lokal nur Loopback; im Container 0.0.0.0, davor sitzt dein Proxy
// Betrieb hinter einem Proxy: TRUST_PROXY = IP (oder Netz) deines Proxys, ALLOW_FROM = wer den Port überhaupt erreichen darf,
// PUBLIC_HOST = Adresse, unter der die App im Browser erreichbar ist (z. B. cockpit.example.org)
export const TRUST_PROXY = (process.env.TRUST_PROXY || '').trim();
export const PUBLIC_HOST = (process.env.PUBLIC_HOST || '').trim().toLowerCase();
export const ALLOW_FROM = (process.env.ALLOW_FROM || '').split(',').map((s) => s.trim()).filter(Boolean);
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
export const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || './backups');
export const TMP_DIR = path.join(UPLOAD_DIR, '.tmp');
const here = path.dirname(fileURLToPath(import.meta.url));
export const DIST = path.resolve(here, '../../frontend/dist');

for (const d of [UPLOAD_DIR, BACKUP_DIR, TMP_DIR]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
