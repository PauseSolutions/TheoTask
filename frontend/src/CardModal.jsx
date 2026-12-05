import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useApp, Chip, PersonPicker, Tabs } from './ctx.jsx';
import { STATUS, addDays, today, thursdayOfWeek, dayLabel, fmtSize, stamp } from './util.js';

const TYPE = { task: 'Aufgabe', ann: 'Bekanntmachung', agenda: 'Punkt für die Ältestenbesprechung', article: 'Artikel', info: 'Info' };
const RUBRICS = ['Listen', 'Anweisungen', 'Zugänge', 'Sicherheit', 'Finanzen'];
const CHANNELS = ['Ansage', 'E-Mail und Ansage', 'E-Mail'];

function DateField({ value, onChange, quick }) {
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="muted" style={{ fontSize: 15 }}>{value ? dayLabel(value) : 'Kein Datum'}</div>
      <div className="row" style={{ gap: 6 }}>
        {quick.map(([label, n]) => <button key={label} type="button" className="btn" onClick={() => onChange(n === null ? null : addDays(today(), n))}>{label}</button>)}
      </div>
      <input type="date" className="inp" style={{ minHeight: 44 }} value={value || ''} onChange={(e) => onChange(e.target.value || null)} aria-label="Datum wählen" />
    </div>
  );
}

export default function CardModal({ id, onClose }) {
  const { projects, tags, reload, setView } = useApp();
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
  useEffect(() => { load().catch(onClose); }, [load, onClose]);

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

  const archive = () => {
    const body = { archived: true, done_on: c.kind === 'ann' ? thursdayOfWeek() : today() };
    if (c.kind === 'task') body.status = 'erledigt';
    run(async () => { await api.patch(`/api/cards/${id}`, body); onClose(); });
  };
  const reopen = () => patch({ archived: false, done_on: null, ...(c.kind === 'task' ? { status: 'offen' } : {}) });
  const del = () => run(async () => { await api.del(`/api/cards/${id}`); onClose(); });
  const archivable = ['task', 'ann', 'agenda'].includes(c.kind);
  const finishLabel = { task: 'Als erledigt archivieren', ann: 'Als angesagt archivieren', agenda: 'Als besprochen archivieren' }[c.kind];

  const addFiles = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length) run(() => api.upload(`/api/cards/${id}/attachments`, files));
  };
  const isImg = (a) => a.mime.startsWith('image/');

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-label="Karte">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
          <div className="row" style={{ gap: 8 }}>
            <Chip c={['#E1F0F1', '#0B5258']}>{TYPE[c.kind]}</Chip>
            {c.archived && <Chip>Archiviert{c.done_on ? ` · ${dayLabel(c.done_on).split(',')[0]}` : ''}</Chip>}
          </div>
          <button className="btn" onClick={onClose}>Schließen</button>
        </div>
        <input className="inp" aria-label="Titel" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveText} maxLength={500}
          style={{ fontSize: 22, fontWeight: 700, minHeight: 56, marginBottom: 22 }} />
        {err && <div className="err" role="alert" style={{ marginBottom: 12 }}>{err}</div>}

        <div className="row" style={{ alignItems: 'flex-start', gap: 30 }}>
          <div className="col" style={{ flex: '2 1 440px', minWidth: 0, gap: 26 }}>
            <div>
              <div className="lbl">{c.kind === 'ann' ? 'Text der Bekanntmachung' : 'Beschreibung und Notizen'}</div>
              <textarea className="ta" style={{ minHeight: 120 }} placeholder="Notiz hinzufügen …" value={note} onChange={(e) => setNote(e.target.value)} onBlur={saveText} />
            </div>

            {c.kind === 'article' && (
              <div>
                <div className="lbl">Link</div>
                <input className="inp" placeholder="https://wol.jw.org/…" defaultValue={c.url} onBlur={(e) => e.target.value !== c.url && patch({ url: e.target.value })} />
                {/^https?:\/\//.test(c.url) && <p style={{ marginTop: 6 }}><a href={c.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0B5258', fontWeight: 600 }}>Artikel öffnen</a></p>}
              </div>
            )}

            <div>
              <div className="lbl">Anhänge</div>
              {preview && (
                <div style={{ background: '#FAF9F6', border: '1px solid #E3E1DA', borderRadius: 12, padding: 14, marginBottom: 12 }}>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
                    <div style={{ fontSize: 15, fontWeight: 600, overflowWrap: 'anywhere' }}>{preview.filename}</div>
                    <button className="btn" onClick={() => setPreview(null)}>Vorschau schließen</button>
                  </div>
                  {isImg(preview)
                    ? <img src={`/api/attachments/${preview.id}?inline=1`} alt={preview.filename} style={{ display: 'block', maxWidth: '100%', maxHeight: 420, margin: '0 auto', borderRadius: 8 }} />
                    : <p className="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>Für diesen Dateityp gibt es keine Vorschau. Lade die Datei herunter.</p>}
                  <p style={{ marginTop: 12 }}><a className="btn" href={`/api/attachments/${preview.id}`}>Herunterladen</a></p>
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
                  <div className="row" style={{ gap: 6, flex: 'none' }}>
                    <button className="btn" onClick={() => setPreview(a)}>Öffnen</button>
                    <button className="btn" onClick={() => run(async () => { if (preview?.id === a.id) setPreview(null); await api.del(`/api/attachments/${a.id}`); })}>Entfernen</button>
                  </div>
                </div>
              ))}
              <label className="btn" style={{ minHeight: 44, marginTop: 10, cursor: 'pointer' }}>
                Datei anhängen
                <input type="file" multiple onChange={addFiles} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
              </label>
              <p className="muted small" style={{ marginTop: 8, lineHeight: 1.5 }}>Bis 25 MB pro Datei. Die Dateien liegen nur auf deinem Server.</p>
            </div>

            <div>
              <div className="lbl">Kommentare</div>
              <form className="row" style={{ gap: 10, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); const t = comment.trim(); if (t) run(async () => { await api.post(`/api/cards/${id}/comments`, { text: t }); setComment(''); }); }}>
                <input className="inp" aria-label="Kommentar" placeholder="Kommentar schreiben …" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={5000} />
                <button className="btn pri" type="submit" style={{ flex: 'none' }}>Senden</button>
              </form>
              {c.comments.filter((x) => x.kind === 'comment').map((x) => (
                <div key={x.id} style={{ display: 'flex', gap: 14, padding: '10px 0', borderTop: '1px solid #EEECE6', marginTop: 10 }}>
                  <span className="muted small" style={{ flex: '0 0 64px', fontWeight: 600 }}>{stamp(x.created_at)}</span>
                  <span style={{ fontSize: 15, lineHeight: 1.45, flex: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.text}</span>
                  <button className="link" onClick={() => run(() => api.del(`/api/comments/${x.id}`))}>Löschen</button>
                </div>
              ))}
            </div>

            {c.kind === 'task' && (
              <div>
                <div className="lbl">Verlauf</div>
                {c.comments.filter((x) => x.kind === 'history').map((x) => (
                  <div key={x.id} style={{ display: 'flex', gap: 14, padding: '8px 0', borderTop: '1px solid #EEECE6' }}>
                    <span className="muted small" style={{ flex: '0 0 64px', fontWeight: 600 }}>{stamp(x.created_at)}</span>
                    <span style={{ fontSize: 15, lineHeight: 1.4 }}>{x.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="col" style={{ flex: '1 1 250px', minWidth: 0, gap: 22 }}>
            {c.kind !== 'info' && (
              <div>
                <div className="lbl">Beteiligte</div>
                <PersonPicker value={c.person_ids} onChange={(ids) => patch({ person_ids: ids })} />
              </div>
            )}

            {c.kind === 'article' && (
              <div>
                <div className="lbl">Tags</div>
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
                  <div className="lbl">Projekt</div>
                  {projects.filter((p) => !p.archived || p.id === c.project_id).length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Projekte. Das geht unter Verwaltung, Projekte.</p>}
                  <div className="row" style={{ gap: 6 }}>
                    <Tabs items={[
                      ...projects.filter((p) => !p.archived || p.id === c.project_id).map((p) => ({ key: p.id, label: p.name, on: c.project_id === p.id, onClick: () => patch({ project_id: p.id }) })),
                      ...(c.project_id ? [{ key: 'none', label: 'Ohne Projekt', on: false, onClick: () => patch({ project_id: null }) }] : []),
                    ]} />
                  </div>
                </div>
                <div>
                  <div className="lbl">Stand</div>
                  <div className="row" style={{ gap: 6 }}>
                    <Tabs items={Object.keys(STATUS).map((s) => ({ key: s, label: STATUS[s][0], on: c.status === s, onClick: () => patch({ status: s, archived: s === 'erledigt', done_on: s === 'erledigt' ? today() : null }) }))} />
                  </div>
                </div>
                <div>
                  <div className="lbl">Wiedervorlage</div>
                  <DateField value={c.due_date} onChange={(v) => patch({ due_date: v })} quick={[['Morgen', 1], ['In 3 Tagen', 3], ['In 1 Woche', 7], ['In 2 Wochen', 14]]} />
                </div>
              </>
            )}

            {c.kind === 'ann' && (
              <>
                <div><div className="lbl">Ansage am</div><DateField value={c.announce_date} onChange={(v) => patch({ announce_date: v })} quick={[['Morgen', 1], ['In 1 Woche', 7], ['In 2 Wochen', 14], ['In 4 Wochen', 28]]} /></div>
                <div><div className="lbl">E-Mail bis</div><DateField value={c.mail_by} onChange={(v) => patch({ mail_by: v })} quick={[['Keine E-Mail', null], ['Heute', 0], ['Morgen', 1], ['In 1 Woche', 7]]} /></div>
                <div><div className="lbl">Kanal</div><div className="row" style={{ gap: 6 }}><Tabs items={CHANNELS.map((n) => ({ label: n, on: c.channel === n, onClick: () => patch({ channel: n }) }))} /></div></div>
              </>
            )}

            {c.kind === 'agenda' && (
              <>
                <div><div className="lbl">Bezug</div><input className="inp" placeholder="z. B. sfg Kap. 1 Abs. 3" defaultValue={c.ref} maxLength={500} onBlur={(e) => e.target.value !== c.ref && patch({ ref: e.target.value })} /></div>
                <div><button className="btn" disabled={c.converted} onClick={() => run(async () => { await api.post(`/api/cards/${id}/convert`); })}>{c.converted ? 'Aufgabe bereits angelegt' : 'Als Aufgabe anlegen'}</button></div>
              </>
            )}

            {c.kind === 'info' && (
              <>
                <div><div className="lbl">Rubrik</div><div className="row" style={{ gap: 6 }}><Tabs items={RUBRICS.map((n) => ({ label: n, on: c.rubric === n, onClick: () => patch({ rubric: n }) }))} /></div></div>
                <div><button className={`tab ${c.confidential ? 'tabon' : ''}`} onClick={() => patch({ confidential: !c.confidential })}>Vertraulich</button></div>
              </>
            )}

            <div className="col" style={{ borderTop: '1px solid #EEECE6', paddingTop: 18, gap: 10 }}>
              <div className="lbl" style={{ marginBottom: 0 }}>Aktionen</div>
              {archivable && !c.archived && <button className="btn pri" onClick={archive}>{finishLabel}</button>}
              {archivable && c.archived && <button className="btn pri" onClick={reopen}>Wieder öffnen</button>}
              {!delAsk && <button className="btn" onClick={() => setDelAsk(true)}>Karte löschen</button>}
              {delAsk && (
                <div className="warnbox">
                  <p style={{ marginBottom: 10 }}>Endgültig löschen, samt Anhängen und Kommentaren? Archivieren ist meistens besser.</p>
                  <div className="row" style={{ gap: 8 }}><button className="btn" onClick={del}>Ja, löschen</button><button className="btn" onClick={() => setDelAsk(false)}>Abbrechen</button></div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
