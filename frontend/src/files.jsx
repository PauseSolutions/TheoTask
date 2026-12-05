import { PALETTE } from './util.js';

export const extOf = (name) => (name.includes('.') ? name.split('.').pop().slice(0, 4).toUpperCase() : 'DATEI');

// Farbe je Dateityp, damit man PDF, Word, Excel und Bilder auf einen Blick unterscheidet
export function fileTone(name, mime = '') {
  const e = extOf(name);
  if (mime.startsWith('image/') || ['PNG', 'JPG', 'JPEG', 'GIF', 'WEBP', 'HEIC'].includes(e)) return PALETTE[3];
  if (e === 'PDF') return PALETTE[2];
  if (['DOC', 'DOCX', 'ODT', 'RTF', 'TXT', 'PAGE'].includes(e)) return PALETTE[1];
  if (['XLS', 'XLSX', 'CSV', 'ODS', 'NUMB'].includes(e)) return PALETTE[4];
  return PALETTE[5];
}

export function FileTile({ name, mime, size = 44 }) {
  const t = fileTone(name, mime);
  return (
    <span aria-hidden="true" style={{ flex: 'none', width: size, height: Math.round(size * 1.15), borderRadius: 10, background: t[0], color: t[1], fontSize: size > 40 ? 12 : 11, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', letterSpacing: '.02em' }}>
      {extOf(name)}
    </span>
  );
}

export const isImage = (f) => (f.mime || '').startsWith('image/');
