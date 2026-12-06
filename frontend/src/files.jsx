import { useRef, useState } from 'react';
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

const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');

// Dateien aus dem Finder auf ein Element ziehen. Gibt Props fürs Element und den Zustand "wird gerade darüber gezogen" zurück.
export function useFileDrop(onFiles) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const props = {
    onDragEnter: (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth.current += 1; setOver(true); },
    onDragOver: (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; },
    onDragLeave: (e) => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); },
    onDrop: (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); depth.current = 0; setOver(false); const f = Array.from(e.dataTransfer.files || []); if (f.length) onFiles(f); },
  };
  return [props, over];
}

// Verfehlt man das Ziel, soll der Browser die Datei nicht öffnen und die App verlassen
export function guardStrayDrops() {
  const stop = (e) => { if (hasFiles(e)) e.preventDefault(); };
  window.addEventListener('dragover', stop); window.addEventListener('drop', stop);
}

// Kleine Vorschau eines Bildanhangs. Lädt erst beim Sichtbarwerden, fällt bei Fehlern auf das Dateisymbol zurück.
export function Thumb({ file, size = 64, radius = 10, onClick, title }) {
  const [bad, setBad] = useState(false);
  const box = { width: size, height: size, borderRadius: radius, flex: 'none', overflow: 'hidden', background: '#ECEBE6', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #E3E1DA', padding: 0 };
  const inner = bad
    ? <FileTile name={file.filename} mime={file.mime} size={Math.round(size * 0.6)} />
    : <img src={`/api/attachments/${file.id}?inline=1`} alt={file.filename} loading="lazy" decoding="async" onError={() => setBad(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />;
  return onClick
    ? <button type="button" className="thumb" style={{ ...box, cursor: 'pointer' }} title={title || file.filename} aria-label={title || `Bild ${file.filename} ansehen`} onClick={onClick}>{inner}</button>
    : <span style={box} title={title || file.filename}>{inner}</span>;
}
