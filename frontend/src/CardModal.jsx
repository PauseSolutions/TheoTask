import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { useApp, Chip, PersonPicker, Tabs } from './ctx.jsx';
import { Icon, IconButton } from './icons.jsx';
import { DateField, PRESETS } from './dates.jsx';
import { STATUS, today, dayLabel, fmtSize, stamp } from './util.js';

const TYPE = { task: ['tasks', 'Aufgabe'], ann: ['megaphone', 'Bekanntmachung'], agenda: ['meeting', 'Punkt für die Ältestenbesprechung'], article: ['book', 'Artikel'], info: ['folder', 'Info'] };
const RUBRICS = ['Listen', 'Anweisungen', 'Zugänge', 'Sicherheit', 'Finanzen'];
const CHANNELS = ['Ansage', 'E-Mail und Ansage', 'E-Mail'];
const FINISH = { task: 'Erledigt', ann: 'Angesagt', agenda: 'Besprochen' };

const Label = ({ icon, children }) => (
  <div className="lbl" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{icon && <Icon n={icon} size={14} />}{children}</div>
);

export default function CardModal({ id, onClose }) {
  const { projects, tags, reload, setView, actions } = useApp();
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
  const archivable = ['task', 'ann', 'agenda'].includes(c.kind);
  const del = () => run(async () => { await api.del(`/api/cards/${id}`); onClose(); });
  const addFiles = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length) run(() => api.upload(`/api/cards/${id}/attachments`, files));
  };
  const isImg = (a) => a.mime.startsWith('image/');
  const [icon, typeName] = TYPE[c.kind];

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="dialog" role="dialog" aria-label="Karte">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14, flexWrap: 'nowrap', gap: 8 }}>
          <div className="row" style={{ gap: 8 }}>
            <Chip c={['#E1F0F1', '#0B5258']}><Icon n={icon} size={15} />{typeName}</Chip>
            {c.archived && <Chip><Icon n="archive" size={14} />Archiviert{c.done_on ? ` · ${dayLabel(c.done_on).split(',')[0]}` : ''}</Chip>}
          </div>
          <div className="acts">
            {archivable && !c.archived && <button type="button" className="ib go txt" style={{ minHeight: 44 }} onClick={async () => { saveText(); await actions.finish(c); onClose(); }}><Icon n="check" size={20} />{FINISH[c.kind]}</button>}
            {archivable && c.archived && <button type="button" className="ib txt" style={{ minHeight: 44 }} onClick={() => patch({ archived: false, done_on: null, ...(c.kind === 'task' ? { status: 'offen' } : {}) })}><Icon n="undo" size={18} />Wieder öffnen</button>}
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
              <textarea className="ta" style={{ minHeight: 110 }} placeholder="Notiz hinzufügen …" value={note} onChange={(e) => setNote(e.target.value)} onBlur={saveText} />
            </div>

            {c.kind === 'article' && (
              <div>
                <Label icon="link">Link</Label>
                <input className="inp" placeholder="https://wol.jw.org/…" defaultValue={c.url} onBlur={(e) => e.target.value !== c.url && patch({ url: e.target.value })} />
                {/^https?:\/\//.test(c.url) && <p style={{ marginTop: 6 }}><a href={c.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0B5258', fontWeight: 600 }}>Artikel öffnen</a></p>}
              </div>
            )}

            <div>
              <Label icon="paperclip">Anhänge</Label>
              {preview && (
                <div style={{ background: '#FAF9F6', border: '1px solid #E3E1DA', borderRadius: 12, padding: 14, marginBottom: 12 }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'nowrap' }}>
                    <div style={{ fontSize: 15, fontWeight: 600, overflowWrap: 'anywhere' }}>{preview.filename}</div>
                    <div className="acts"><IconButton icon="download" label="Herunterladen" href={`/api/attachments/${preview.id}`} /><IconButton icon="x" label="Vorschau schließen" onClick={() => setPreview(null)} /></div>
                  </div>
                  {isImg(preview)
                    ? <img src={`/api/attachments/${preview.id}?inline=1`} alt={preview.filename} style={{ display: 'block', maxWidth: '100%', maxHeight: 420, margin: '0 auto', borderRadius: 8 }} />
                    : <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>Für diesen Dateityp gibt es keine Vorschau. Lade die Datei herunter.</p>}
                </div>
              )}
              {c.attachments.length === 0 && <p className="muted" style={{ fontSize: 15, marginBottom: 10 }}>Noch keine Dateien angehängt.</p>}
              {c.attachments.map((a) => (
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
              {c.comments.filter((x) => x.kind === 'comment').map((x) => (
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
                {c.comments.filter((x) => x.kind === 'history').map((x) => (
                  <div key={x.id} style={{ display: 'flex', gap: 14, padding: '8px 0', borderTop: '1px solid #EEECE6' }}>
                    <span className="muted small" style={{ flex: '0 0 64px', fontWeight: 600 }}>{stamp(x.created_at)}</span>
                    <span style={{ fontSize: 15, lineHeight: 1.4 }}>{x.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="col" style={{ flex: '1 1 270px', minWidth: 0, gap: 22 }}>
            {c.kind !== 'info' && (
              <div>
                <Label icon="people">Beteiligte</Label>
                <PersonPicker value={c.person_ids} onChange={(ids) => patch({ person_ids: ids })} />
              </div>
            )}

            {c.kind === 'article' && (
              <div>
                <Label icon="tag">Tags</Label>
                {tags.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Tags. Lege sie unter Themen und Artikel an.</p>}
                <div className="row" style={{ gap: 6 }}>
                  <Tabs items={tags.map((t) => { const on = c.tag_ids.includes(t.id); return { key: t.id, label: t.name, on, onClick: () => patch({ tag_ids: on ? c.tag_ids.filter((i) => i !== t.id) : [...c.tag_ids, t.id] }) }; })} />
                </div>
                <div style={{ marginTop: 6 }}><button className="link" onClick={() => { setView('themen'); onClose(); }}>Tags verwalten</button></div>
              </div>
            )}

            {c.kind === 'task' && (
              <>
                <div>
                  <Label icon="repeat">Stand</Label>
                  <div className="seg" role="group" aria-label="Stand" style={{ flexWrap: 'wrap' }}>
                    {Object.keys(STATUS).map((s) => (
                      <button key={s} type="button" className={c.status === s ? 'on' : ''} aria-pressed={c.status === s} onClick={() => patch({ status: s, archived: s === 'erledigt', done_on: s === 'erledigt' ? today() : null })}>{STATUS[s][0]}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label icon="clock">Wiedervorlage</Label>
                  <DateField value={c.due_date} onChange={(v) => patch({ due_date: v })} presets={PRESETS.follow} />
                </div>
                <div>
                  <Label icon="briefcase">Projekt</Label>
                  {projects.filter((p) => !p.archived || p.id === c.project_id).length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Projekte. Das geht unter Verwaltung, Projekte.</p>}
                  <div className="row" style={{ gap: 6 }}>
                    <Tabs items={[
                      ...projects.filter((p) => !p.archived || p.id === c.project_id).map((p) => ({ key: p.id, label: p.name, on: c.project_id === p.id, onClick: () => patch({ project_id: c.project_id === p.id ? null : p.id }) })),
                    ]} />
                  </div>
                </div>
              </>
            )}

            {c.kind === 'ann' && (
              <>
                <div><Label icon="calendar">Ansage am</Label><DateField value={c.announce_date} onChange={(v) => patch({ announce_date: v })} presets={PRESETS.ann} /></div>
                <div><Label icon="mail">E-Mail bis</Label><DateField value={c.mail_by} onChange={(v) => patch({ mail_by: v })} presets={PRESETS.mail} /></div>
                <div><Label icon="megaphone">Kanal</Label><div className="seg" role="group" aria-label="Kanal" style={{ flexWrap: 'wrap' }}>{CHANNELS.map((n) => <button key={n} type="button" className={c.channel === n ? 'on' : ''} aria-pressed={c.channel === n} onClick={() => patch({ channel: n })}>{n}</button>)}</div></div>
              </>
            )}

            {c.kind === 'agenda' && (
              <>
                <div><Label icon="book">Bezug</Label><input className="inp" placeholder="z. B. sfg Kap. 1 Abs. 3" defaultValue={c.ref} maxLength={500} onBlur={(e) => e.target.value !== c.ref && patch({ ref: e.target.value })} /></div>
                <div><button className="ib txt" style={{ minHeight: 44 }} disabled={c.converted} onClick={() => run(async () => { await api.post(`/api/cards/${id}/convert`); })}><Icon n="arrowRight" size={18} />{c.converted ? 'Aufgabe bereits angelegt' : 'Als Aufgabe anlegen'}</button></div>
              </>
            )}

            {c.kind === 'info' && (
              <>
                <div><Label icon="folder">Rubrik</Label><div className="row" style={{ gap: 6 }}><Tabs items={RUBRICS.map((n) => ({ label: n, on: c.rubric === n, onClick: () => patch({ rubric: n }) }))} /></div></div>
                <div><button className={`ib txt ${c.confidential ? 'on' : ''}`} style={{ minHeight: 44 }} aria-pressed={c.confidential} onClick={() => patch({ confidential: !c.confidential })}><Icon n="lock" size={18} />Vertraulich</button></div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
