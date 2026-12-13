import type { Express } from 'express';
import multer from 'multer';
import { simpleParser, type AddressObject, type ParsedMail } from 'mailparser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { q } from '../db.ts';
import { UPLOAD_DIR } from '../config.ts';
import { wrap } from '../http.ts';

export default function attachmentRoutes(app: Express): void {
  const upload = multer({
    storage: multer.diskStorage({
      destination: UPLOAD_DIR,
      filename: (req, file, cb) => cb(null, crypto.randomBytes(24).toString('hex')),
    }),
    limits: { fileSize: 25 * 1024 * 1024, files: 10 },
  });
  const SAFE_INLINE = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
  const cleanFilename = (n: string) => Buffer.from(n, 'latin1').toString('utf8').replace(/[\x00-\x1f\\/]/g, '_').slice(0, 200) || 'Datei';

  app.post('/api/cards/:id/attachments', upload.array('files', 10), wrap(async (req, res) => {
    const cid = Number(req.params.id);
    const files = (req.files ?? []) as Express.Multer.File[];
    const exists = await q('SELECT 1 FROM cards WHERE id=$1', [cid]);
    if (!exists.length) {
      for (const f of files) fs.promises.unlink(f.path).catch(() => {});
      return res.status(404).json({ error: 'Nicht gefunden.' });
    }
    const out = [];
    for (const f of files) {
      const mime = SAFE_INLINE.has(f.mimetype) ? f.mimetype : 'application/octet-stream';
      const r = await q(
        'INSERT INTO attachments(card_id, filename, stored_name, mime, size) VALUES ($1,$2,$3,$4,$5) RETURNING id, filename, mime, size, created_at',
        [cid, cleanFilename(f.originalname), f.filename, mime, f.size]
      );
      out.push(r[0]);
    }
    res.status(201).json(out);
  }));

  app.get('/api/attachments/:id', wrap(async (req, res) => {
    const r = (await q('SELECT filename, stored_name, mime FROM attachments WHERE id=$1', [Number(req.params.id)]))[0];
    if (!r) return res.status(404).json({ error: 'Nicht gefunden.' });
    const inline = SAFE_INLINE.has(r.mime) && req.query.inline === '1';
    res.setHeader('Content-Type', r.mime);
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(r.filename)}`);
    if (inline) res.setHeader('Cache-Control', 'private, max-age=86400'); // Anhänge ändern sich nie: Bilder im Browser merken, Vorschauen laden dann sofort
    res.sendFile(path.join(UPLOAD_DIR, r.stored_name), (e) => { if (e && !res.headersSent) res.status(404).json({ error: 'Datei fehlt.' }); });
  }));

  // E-Mail-Dateien (.eml) lesbar machen: Kopf, Text und Namen der Anhänge. Das HTML wird im Browser bereinigt.
  app.get('/api/attachments/:id/eml', wrap(async (req, res) => {
    const r = (await q('SELECT filename, stored_name FROM attachments WHERE id=$1', [Number(req.params.id)]))[0];
    if (!r) return res.status(404).json({ error: 'Nicht gefunden.' });
    if (!/\.eml$/i.test(r.filename)) return res.status(400).json({ error: 'Keine E-Mail-Datei.' });
    let m: ParsedMail;
    try { m = await simpleParser(await fs.promises.readFile(path.join(UPLOAD_DIR, r.stored_name)), { skipImageLinks: true }); }
    catch { return res.status(422).json({ error: 'Die E-Mail konnte nicht gelesen werden.' }); }
    const addr = (a: AddressObject | AddressObject[] | undefined): string[] => (a ? ([] as AddressObject[]).concat(a).flatMap((x) => x.value || []).map((v) => (v.name ? `${v.name} <${v.address || ''}>` : v.address || '')).filter(Boolean) : []);
    res.json({
      subject: m.subject || '', from: addr(m.from), to: addr(m.to), cc: addr(m.cc),
      date: m.date ? m.date.toISOString() : null,
      html: typeof m.html === 'string' ? m.html.slice(0, 500000) : '', text: (m.text || '').slice(0, 200000),
      attachments: (m.attachments || []).filter((a) => !a.related).map((a) => ({ filename: a.filename || 'Anhang', size: a.size || 0 })),
    });
  }));

  app.delete('/api/attachments/:id', wrap(async (req, res) => {
    const r = (await q('DELETE FROM attachments WHERE id=$1 RETURNING stored_name', [Number(req.params.id)]))[0];
    if (r) fs.promises.unlink(path.join(UPLOAD_DIR, r.stored_name)).catch(() => {});
    res.json({ ok: true });
  }));
}
