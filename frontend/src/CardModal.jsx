import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useApp, Chip, PersonPicker, Tabs } from './ctx.jsx';
import { Icon, IconButton } from './icons.jsx';
import CardFields, { Label } from './CardFields.jsx';
import EmlPreview from './EmlPreview.jsx';
import { useFileDrop, Thumb } from './files.jsx';
import CloseX from './CloseX.jsx';
import StepsEditor from './StepsEditor.jsx';
import RichNote from './RichNote.jsx';
import { STATUS, today, dayLabel, fmtSize, stamp } from './util.js';

const TYPE = { task: ['tasks', 'Aufgabe'], ann: ['megaphone', 'Bekanntmachung'], agenda: ['meeting', 'Punkt für die Ältestenbesprechung'], article: ['book', 'Artikel'], info: ['folder', 'Info'], event: ['calendar', 'Termin'] };
const FINISH = { task: 'Erledigt', ann: 'Angesagt', agenda: 'Besprochen' };

export default function CardModal({ id, onClose }) {
  const { projects, tags, reload, setView, actions, openFollowUp, me } = useApp();
  const [c, setC] = useState(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [comment, setComment] = useState('');
  const [preview, setPreview] = useState(null);
  const [delAsk, setDelAsk] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const d = await api.get(`/api/cards/${id}`);
    setC(d); setTitle(d.title); setNote(d.note);
  }, [id]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const refTimer = useRef(null);
  const dropRef = useRef(() => {});
  const [dropProps, dropping] = useFileDrop((f) => dropRef.current(f));
  useEffect(() => { load().catch(() => closeRef.current()); }, [load]);
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  if (!c) return null;

  const run = async (fn) => {
    setErr('');
    try { await fn(); await load(); await reload(); } catch (e) { setErr(e.message); }
  };
  const patch = (body) => run(() => api.patch(`/api/cards/${id}`, body));
  const saveText = () => {
    const body = {};
    if (title.trim() && title !== c.title) body.title = title;
    if (note !== c.note) body.note = note;
    if (Object.keys(body).length) patch(body);
  };
  const close = async () => { saveText(); onClose(); };
  const onField = (part) => {
    if ('status' in part) { patch({ status: part.status, archived: part.status === 'erledigt', done_on: part.status === 'erledigt' ? today() : null }); return; }
    if ('ref' in part) { // Tippen: erst nach kurzer Pause speichern
      setC((o) => ({ ...o, ref: part.ref })); clearTimeout(refTimer.current);
      refTimer.current = setTimeout(() => patch({ ref: part.ref }), 700); return;
    }
    patch(part);
  };
  dropRef.current = (f) => run(() => api.upload(`/api/cards/${id}/attachments`, f));
  const archivable = ['task', 'ann', 'agenda'].includes(c.kind);
  const del = async () => {
    setErr('');
    try { await api.del(`/api/cards/${id}`); onClose(); await reload(); } catch (e) { setErr(e.message); }
  };
  const addFiles = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length) run(() => api.upload(`/api/cards/${id}/attachments`, files));
  };
  const isImg = (a) => a.mime.startsWith('image/');
  const images = c.attachments.filter(isImg);
  const stepImg = (d) => { const i = images.findIndex((x) => x.id === preview?.id); if (i < 0) return; setPreview(images[(i + d + images.length) % images.length]); };
  const [icon, typeName] = TYPE[c.kind];

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <CloseX onClick={close} />
      <div className={`dialog ${dropping ? 'dropping' : ''}`} role="dialog" aria-label="Karte" {...dropProps}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14, gap: 8 }}>
          <div className="row" style={{ gap: 8 }}>
            <Chip c={['#E1F0F1', '#0B5258']}><Icon n={icon} size={15} />{typeName}</Chip>
            {c.archived && <Chip><Icon n="archive" size={14} />Archiviert{c.done_on ? ` · ${dayLabel(c.done_on).split(',')[0]}` : ''}</Chip>}
          </div>
          <div className="acts">
            {archivable && !c.archived && <button type="button" className="ib go txt" style={{ minHeight: 44 }} onClick={async () => { saveText(); await actions.finish(c); onClose(); }}><Icon n="check" size={20} />{FINISH[c.kind]}</button>}
            {archivable && c.archived && <button type="button" className="ib txt" style={{ minHeight: 44 }} onClick={() => patch({ archived: false, done_on: null, ...(c.kind === 'task' ? { status: 'offen' } : {}) })}><Icon n="undo" size={18} />Wieder öffnen</button>}
            {c.kind === 'task' && !c.archived && c.person_ids.some((id) => id !== me?.id) && <IconButton icon="chat" text="Nachfragen" label="Bei den Beteiligten nachfragen" onClick={() => { const o = c.person_ids.filter((id) => id !== me?.id); openFollowUp(o[0], o); }} />}
            <IconButton icon="trash" label="Karte löschen" tone="danger" onClick={() => setDelAsk(!delAsk)} pressed={delAsk} />
            <IconButton icon="x" label="Schließen (Esc)" tone="flat" onClick={close} />
          </div>
        </div>
        {delAsk && (
          <div className="warnbox row" style={{ marginBottom: 14, justifyContent: 'space-between' }}>
            <span style={{ flex: '1 1 260px' }}>Endgültig löschen, samt Anhängen und Kommentaren? Archivieren ist meistens besser.</span>
            <span className="row" style={{ gap: 8 }}><button className="btn" onClick={del}>Ja, löschen</button><button className="btn" onClick={() => setDelAsk(false)}>Abbrechen</button></span>
          </div>
        )}
        <input className="inp" aria-label="Titel" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveText} maxLength={500}
          style={{ fontSize: 22, fontWeight: 700, minHeight: 56, marginBottom: 22 }} />
        {err && <div className="err" role="alert" style={{ marginBottom: 12 }}>{err}</div>}

        <div className="row" style={{ alignItems: 'flex-start', gap: 30 }}>
          <div className="col" style={{ flex: '2 1 440px', minWidth: 0, gap: 26 }}>
            <div>
              <Label icon="edit">{c.kind === 'ann' ? 'Text der Bekanntmachung' : 'Beschreibung und Notizen'}</Label>
              <RichNote value={note} onChange={setNote} onCommit={(v) => patch({ note: v })} />
            </div>

            {c.kind === 'article' && (
              <div>
                <Label icon="link">Link</Label>
                <input className="inp" placeholder="https://wol.jw.org/…" defaultValue={c.url} onBlur={(e) => e.target.value !== c.url && patch({ url: e.target.value })} />
                {/^https?:\/\//.test(c.url) && <p style={{ marginTop: 6 }}><a href={c.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0B5258', fontWeight: 600 }}>Artikel öffnen</a></p>}
              </div>
            )}

            {c.kind === 'task' && (
              <div>
                <Label icon="list">Schritte</Label>
                <p className="muted small" style={{ margin: '-4px 0 10px', lineHeight: 1.5 }}>Mehrere Personen nacheinander: Der nächste Schritt ist erst dran, wenn der vorherige erledigt ist. In der Liste steht immer, wer gerade dran ist.</p>
                <StepsEditor steps={c.subtasks || []}
                  onAdd={(title, person_ids) => run(() => api.post(`/api/cards/${id}/subtasks`, { title, person_ids }))}
                  onUpdate={(s, part) => run(() => api.patch(`/api/subtasks/${s.id}`, part))}
                  onToggle={(s) => run(() => api.patch(`/api/subtasks/${s.id}`, { done: !s.done }))}
                  onDelete={(s) => run(() => api.del(`/api/subtasks/${s.id}`))}
                  onMove={(s, dir) => { const ids = (c.subtasks || []).map((x) => x.id); const i = ids.indexOf(s.id); const j = i + dir; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; run(() => api.put(`/api/cards/${id}/subtasks/order`, { ids })); }} />
              </div>
            )}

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
                      {(a.filename.includes('.') ? a.filename.split('.').pop() : 'Datei').slice(0, 4).toUpperCase()}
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

            <div>
              <Label icon="edit">Kommentare</Label>
              <form className="row" style={{ gap: 10, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); const t = comment.trim(); if (t) run(async () => { await api.post(`/api/cards/${id}/comments`, { text: t }); setComment(''); }); }}>
                <input className="inp" aria-label="Kommentar" placeholder="Kommentar schreiben …" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={5000} />
                <button className="ib go" type="submit" aria-label="Kommentar senden" title="Senden (Enter)" style={{ width: 48, height: 48 }}><Icon n="arrowRight" size={20} /></button>
              </form>
              {c.kind !== 'task' && c.comments.filter((x) => x.kind === 'comment').map((x) => (
                <div key={x.id} style={{ display: 'flex', gap: 14, padding: '10px 0', borderTop: '1px solid #EEECE6', marginTop: 10, alignItems: 'flex-start' }}>
                  <span className="muted small" style={{ flex: '0 0 64px', fontWeight: 600 }}>{stamp(x.created_at)}</span>
                  <span style={{ fontSize: 15, lineHeight: 1.45, flex: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.text}</span>
                  <IconButton icon="trash" label="Kommentar löschen" tone="flat" onClick={() => run(() => api.del(`/api/comments/${x.id}`))} size={18} />
                </div>
              ))}
            </div>

            {c.kind === 'task' && (
              <div>
                <Label icon="clock">Verlauf</Label>
                {c.comments.map((x) => (
                  <div key={x.id} style={{ display: 'flex', gap: 14, padding: '8px 0', borderTop: '1px solid #EEECE6', alignItems: 'flex-start' }}>
                    <span className="muted small" style={{ flex: '0 0 64px', fontWeight: 600 }}>{stamp(x.created_at)}</span>
                    {x.kind === 'comment' && <span style={{ flex: 'none', color: '#0B5258', marginTop: 1 }} title="Kommentar"><Icon n="chat" size={16} /></span>}
                    <span style={{ fontSize: 15, lineHeight: 1.4, flex: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontWeight: x.kind === 'comment' ? 600 : 400 }}>{x.text}</span>
                    <IconButton icon="trash" label={x.kind === 'comment' ? 'Kommentar löschen' : 'Eintrag löschen'} tone="flat" onClick={() => run(() => api.del(`/api/comments/${x.id}`))} size={18} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ flex: '1 1 270px', minWidth: 0 }}>
            <CardFields kind={c.kind} v={c} onChange={onField}
              onManageTags={() => { setView('themen'); onClose(); }} onManageRubrics={() => { setView('infos'); onClose(); }} />
            {c.kind === 'agenda' && (
              <div style={{ marginTop: 22 }}><button className="ib txt" style={{ minHeight: 44 }} disabled={c.converted} onClick={() => run(async () => { await api.post(`/api/cards/${id}/convert`); })}><Icon n="arrowRight" size={18} />{c.converted ? 'Aufgabe bereits angelegt' : 'Als Aufgabe anlegen'}</button></div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
