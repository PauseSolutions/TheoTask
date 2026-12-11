// Einstiegspunkt: baut den Server zusammen. Die Schnittstellen stehen in routes/, die Schutzmaßnahmen in middleware.js.
import express from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { migrate } from './db.js';
import { cleanupSessions } from './auth.js';
import { PORT, HOST, DIST } from './config.js';
import { installGuards } from './middleware.js';
import { publicAuthRoutes, sessionGuard } from './routes/auth.js';
import bootstrapRoutes from './routes/bootstrap.js';
import peopleRoutes from './routes/people.js';
import projectRoutes from './routes/projects.js';
import rubricRoutes from './routes/rubrics.js';
import cardRoutes from './routes/cards.js';
import attachmentRoutes from './routes/attachments.js';
import settingsRoutes from './routes/settings.js';
import subtaskRoutes from './routes/subtasks.js';
import exportRoutes from './routes/export.js';
import backupRoutes, { startAutoBackup } from './routes/backup.js';

const app = express();
installGuards(app);
publicAuthRoutes(app);
sessionGuard(app); // ab hier nur mit gültiger Sitzung
for (const routes of [bootstrapRoutes, peopleRoutes, projectRoutes, rubricRoutes, cardRoutes, attachmentRoutes, settingsRoutes, subtaskRoutes, exportRoutes, backupRoutes]) routes(app);

app.use('/api', (req, res) => res.status(404).json({ error: 'Nicht gefunden.' }));

// ---------- Frontend (lokal aus einem Prozess; auf dem Server liefert nginx die Dateien aus)
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, {
    index: false, maxAge: '1h',
    // Service Worker und Manifest nie lange zwischenspeichern, sonst kommen Updates nicht an
    setHeaders: (res, file) => { if (/(sw\.js|manifest\.webmanifest)$/.test(file)) res.setHeader('Cache-Control', 'no-cache'); },
  }));
  app.get('*', (req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

// ---------- Fehler: keine Details nach außen
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === '23505') return res.status(409).json({ error: 'Gibt es schon.' });
  if (err.code === '23503') return res.status(400).json({ error: 'Verweis ungültig.' });
  if (err instanceof multer.MulterError) return res.status(413).json({ error: 'Datei zu groß oder zu viele Dateien.' });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'Ungültige Anfrage.' });
  if (err.status === 400) return res.status(400).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Serverfehler.' });
});

await migrate();
cleanupSessions().catch(() => {});
setInterval(() => cleanupSessions().catch(() => {}), 3_600_000).unref();
app.listen(PORT, HOST, () => console.log(`TheoTask läuft auf http://${HOST}:${PORT}`));
startAutoBackup();
