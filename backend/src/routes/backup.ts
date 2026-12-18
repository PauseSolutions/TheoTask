import type { Express } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { q } from '../db.ts';
import { createBackupFile, importBackup, listBackups, writeBackup, BACKUP_NAME, KEEP_DEFAULT, KEEP_MIN, KEEP_MAX, validKeep } from '../backup.ts';
import { verifyPassword, lockedFor, recordFail, recordSuccess } from '../auth.ts';
import { UPLOAD_DIR, BACKUP_DIR, TMP_DIR } from '../config.ts';
import { wrap, bad } from '../http.ts';

const importUpload = multer({ dest: TMP_DIR, limits: { fileSize: 2 * 1024 ** 3, files: 1, fields: 5 } });

// Wie viele automatische Sicherungen bleiben: Einstellung des Servers (nicht Teil einer Sicherung)
const getKeep = async (): Promise<number> => {
  const v = (await q("SELECT value FROM settings WHERE key='backup_keep'"))[0]?.value?.keep;
  return validKeep(v) ? v : KEEP_DEFAULT;
};

export default function backupRoutes(app: Express): void {
  let importing = false;

  const backupStatus = async () => ({
    files: listBackups(BACKUP_DIR),
    keep: await getKeep(),
    last_export: (await q("SELECT value FROM settings WHERE key='last_export'"))[0]?.value?.at || null,
    counts: (await q(`SELECT
      (SELECT count(*)::int FROM cards) AS cards, (SELECT count(*)::int FROM people) AS people,
      (SELECT count(*)::int FROM projects) AS projects, (SELECT count(*)::int FROM attachments) AS attachments`))[0],
  });

  app.get('/api/backup/status', wrap(async (req, res) => res.json(await backupStatus())));

  app.get('/api/backup/export', wrap(async (req, res) => {
    // octet-stream statt application/zip: Safari entpackt ZIP-Downloads sonst von selbst und die Sicherung wäre kaputt
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="theotask-sicherung-${new Date().toISOString().slice(0, 10)}.zip"`);
    await writeBackup(res, UPLOAD_DIR);
    await q("INSERT INTO settings(key, value) VALUES ('last_export', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ at: new Date().toISOString() })]);
  }));

  // Anzahl der Sicherungen, die der Server behält. Überzählige ältere werden erst bei der nächsten Sicherung gelöscht.
  app.put('/api/backup/settings', wrap(async (req, res) => {
    const keep = req.body?.keep;
    if (!validKeep(keep)) return bad(res, `Bitte eine Zahl von ${KEEP_MIN} bis ${KEEP_MAX} wählen.`);
    await q("INSERT INTO settings(key, value) VALUES ('backup_keep', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ keep })]);
    res.json(await backupStatus());
  }));

  app.post('/api/backup/create', wrap(async (req, res) => {
    await createBackupFile(BACKUP_DIR, UPLOAD_DIR, 'theotask', await getKeep());
    res.status(201).json(await backupStatus());
  }));

  app.get('/api/backup/files/:name', wrap(async (req, res) => {
    if (!BACKUP_NAME.test(req.params.name)) return res.status(404).json({ error: 'Nicht gefunden.' });
    res.setHeader('Content-Type', 'application/octet-stream');
    res.download(path.join(BACKUP_DIR, req.params.name), req.params.name, (e) => { if (e && !res.headersSent) res.status(404).json({ error: 'Nicht gefunden.' }); });
  }));

  app.delete('/api/backup/files/:name', wrap(async (req, res) => {
    if (!BACKUP_NAME.test(req.params.name)) return res.status(404).json({ error: 'Nicht gefunden.' });
    fs.rmSync(path.join(BACKUP_DIR, req.params.name), { force: true });
    res.json(await backupStatus());
  }));

  // Ersetzt ALLE Daten. Vorher: Passwort-Abfrage und automatische Sicherheitskopie.
  app.post('/api/backup/import', importUpload.single('file'), wrap(async (req, res) => {
    const tmp = req.file?.path;
    try {
      if (!tmp) return bad(res, 'Keine Datei gewählt.');
      const keys = [`import:${req.user.id}`];
      const wait = lockedFor(keys);
      if (wait > 0) return res.status(429).json({ error: 'Zu viele Versuche. Bitte später erneut.' });
      const [u] = await q('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
      if (!(await verifyPassword(String(req.body?.password || ''), u.password_hash))) {
        recordFail(keys);
        return res.status(403).json({ error: 'Passwort falsch.' });
      }
      recordSuccess(keys);
      if (importing) return res.status(409).json({ error: 'Es läuft schon ein Import.' });
      importing = true;
      try {
        const safety = await createBackupFile(BACKUP_DIR, UPLOAD_DIR, 'vor-import');
        const counts = await importBackup(tmp, UPLOAD_DIR);
        res.json({ ok: true, counts, safety_copy: safety });
      } finally {
        importing = false;
      }
    } finally {
      if (tmp) fs.rm(tmp, { force: true }, () => {});
    }
  }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Nicht gefunden.' }));
}

// Automatische Tagessicherung: beim Start und stündlich prüfen, ob die letzte älter als 20 Stunden ist
async function autoBackupTick() {
  try {
    const last = listBackups(BACKUP_DIR).find((b) => b.kind === 'auto');
    if (!last || Date.now() - Date.parse(last.created) > 20 * 3600 * 1000) await createBackupFile(BACKUP_DIR, UPLOAD_DIR, 'theotask', await getKeep());
  } catch (e) {
    console.error('Automatische Sicherung fehlgeschlagen:', e instanceof Error ? e.message : e);
  }
}
export function startAutoBackup() {
  setTimeout(autoBackupTick, 20_000).unref();
  setInterval(autoBackupTick, 3_600_000).unref();
}
