import { useState, type ChangeEvent } from 'react';
import type { Attachment, CardDetail } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { Icon, IconButton } from '../icons.tsx';
import { Label } from '../CardFields.tsx';
import EmlPreview from '../EmlPreview.tsx';
import { Thumb } from '../files.tsx';
import { fmtSize } from '../util.ts';

// Anhänge einer Karte: Bildergalerie mit Vorschau, andere Dateien als Liste, Hochladen
export default function Attachments({ c, id, run }: { c: CardDetail; id: number; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [preview, setPreview] = useState<Attachment | null>(null);
  const addFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length) run(() => api.upload(`/api/cards/${id}/attachments`, files));
  };
  const isImg = (a: Attachment) => a.mime.startsWith('image/');
  const images = c.attachments.filter(isImg);
  const stepImg = (d: number) => { const i = images.findIndex((x) => x.id === preview?.id); if (i < 0) return; setPreview(images[(i + d + images.length) % images.length] ?? null); };

  return (
  <div>
    <Label icon="paperclip">Anhänge</Label>
    {images.length > 0 && (
      <div className="gallery" role="list" aria-label="Bilder">
        {images.map((a) => (
          <div key={a.id} className={`gal-item ${preview?.id === a.id ? 'on' : ''}`} role="listitem">
            <Thumb file={a} size={96} radius={12} onClick={() => setPreview(preview?.id === a.id ? null : a)} />
            <button type="button" className="gal-x" aria-label={`${a.filename} entfernen`} title="Entfernen" onClick={() => run(async () => { if (preview?.id === a.id) setPreview(null); await api.del(`/api/attachments/${a.id}`); })}><Icon n="x" size={14} /></button>
          </div>
        ))}
      </div>
    )}
    {preview && (
      <div style={{ background: '#FAF9F6', border: '1px solid #E3E1DA', borderRadius: 12, padding: 14, marginBottom: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'nowrap' }}>
          <div style={{ fontSize: 15, fontWeight: 600, overflowWrap: 'anywhere' }}>{preview.filename}</div>
          <div className="acts">
            {isImg(preview) && images.length > 1 && (
              <>
                <IconButton icon="chevL" label="Vorheriges Bild" onClick={() => stepImg(-1)} />
                <span className="muted small" style={{ fontWeight: 700 }} aria-live="polite">{images.findIndex((i) => i.id === preview.id) + 1} / {images.length}</span>
                <IconButton icon="chevR" label="Nächstes Bild" onClick={() => stepImg(1)} />
              </>
            )}
            <IconButton icon="download" label="Herunterladen" href={`/api/attachments/${preview.id}`} /><IconButton icon="x" label="Vorschau schließen" onClick={() => setPreview(null)} />
          </div>
        </div>
        {isImg(preview)
          ? <img src={`/api/attachments/${preview.id}?inline=1`} alt={preview.filename} style={{ display: 'block', maxWidth: '100%', maxHeight: 420, margin: '0 auto', borderRadius: 8 }} />
          : /\.eml$/i.test(preview.filename) ? <EmlPreview id={preview.id} />
          : <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>Für diesen Dateityp gibt es keine Vorschau. Lade die Datei herunter.</p>}
      </div>
    )}
    {c.attachments.length === 0 && <p className="muted" style={{ fontSize: 15, marginBottom: 10 }}>Noch keine Dateien angehängt.</p>}
    {c.attachments.filter((a) => !isImg(a)).map((a) => (
      <div key={a.id} className="row" style={{ justifyContent: 'space-between', gap: 10, padding: '8px 0', borderTop: '1px solid #EEECE6', flexWrap: 'nowrap' }}>
        <button className="t" onClick={() => setPreview(a)} style={{ minWidth: 0, flex: 1, fontWeight: 500, display: 'flex', gap: 12, alignItems: 'center' }}>
          <span style={{ flex: 'none', width: 44, height: 36, borderRadius: 8, background: '#ECEBE6', color: '#3D434B', fontSize: 12, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
            {(a.filename.includes('.') ? (a.filename.split('.').pop() ?? '') : 'Datei').slice(0, 4).toUpperCase()}
          </span>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'block', fontSize: 15, fontWeight: 600, overflowWrap: 'anywhere' }}>{a.filename}</span>
            <span className="muted small" style={{ display: 'block', fontWeight: 400 }}>{fmtSize(a.size)}</span>
          </span>
        </button>
        <div className="acts">
          <IconButton icon="search" label="Öffnen" onClick={() => setPreview(a)} />
          <IconButton icon="trash" label="Entfernen" tone="danger" onClick={() => run(async () => { if (preview?.id === a.id) setPreview(null); await api.del(`/api/attachments/${a.id}`); })} />
        </div>
      </div>
    ))}
    <label className="ib txt" style={{ minHeight: 44, marginTop: 10, cursor: 'pointer' }}>
      <Icon n="upload" size={18} />Datei anhängen
      <input type="file" multiple onChange={addFiles} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
    </label>
    <p className="muted small" style={{ marginTop: 8, lineHeight: 1.5 }}>Bis 25 MB pro Datei. Die Dateien liegen nur auf deinem Server.</p>
  </div>
  );
}

