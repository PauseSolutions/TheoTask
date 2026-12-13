import { useCallback, useEffect, useRef, useState } from 'react';
import type { CardDetail, CardKind } from '../../shared/types.ts';
import { api } from './api.ts';
import { useApp, Chip } from './ctx.tsx';
import { Icon, IconButton } from './icons.tsx';
import CardFields, { Label } from './CardFields.tsx';
import { useFileDrop } from './files.tsx';
import CloseX from './CloseX.tsx';
import StepsEditor from './StepsEditor.tsx';
import RichNote from './RichNote.tsx';
import Attachments from './card/Attachments.tsx';
import { Comments, History } from './card/Comments.tsx';
import { today, dayLabel, errMsg } from './util.ts';
import type { FieldValues } from './CardFields.tsx';

const TYPE: Record<CardKind, [icon: string, name: string]> = { task: ['tasks', 'Aufgabe'], ann: ['megaphone', 'Bekanntmachung'], agenda: ['meeting', 'Punkt für die Ältestenbesprechung'], article: ['book', 'Artikel'], info: ['folder', 'Info'], event: ['calendar', 'Termin'] };
const FINISH: Record<string, string> = { task: 'Erledigt', ann: 'Angesagt', agenda: 'Besprochen' };

export default function CardModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { reload, setView, actions, openFollowUp, me } = useApp();
  const [c, setC] = useState<CardDetail | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [delAsk, setDelAsk] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const d = await api.get<CardDetail>(`/api/cards/${id}`);
    setC(d); setTitle(d.title); setNote(d.note);
  }, [id]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const refTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dropRef = useRef<(f: File[]) => void>(() => {});
  const [dropProps, dropping] = useFileDrop((f) => dropRef.current(f));
  useEffect(() => { load().catch(() => closeRef.current()); }, [load]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);

  if (!c) return null;

  const run = async (fn: () => Promise<unknown>): Promise<void> => {
    setErr('');
    try { await fn(); await load(); await reload(); } catch (e) { setErr(errMsg(e)); }
  };
  const patch = (body: Record<string, unknown>) => run(() => api.patch(`/api/cards/${id}`, body));
  const saveText = () => {
    const body: Record<string, unknown> = {};
    if (title.trim() && title !== c.title) body.title = title;
    if (note !== c.note) body.note = note;
    if (Object.keys(body).length) patch(body);
  };
  const close = async () => { saveText(); onClose(); };
  const onField = (part: Partial<FieldValues>) => {
    if ('status' in part) { patch({ status: part.status, archived: part.status === 'erledigt', done_on: part.status === 'erledigt' ? today() : null }); return; }
    if ('ref' in part) { // Tippen: erst nach kurzer Pause speichern
      setC((o) => (o ? { ...o, ref: part.ref ?? '' } : o)); clearTimeout(refTimer.current);
      refTimer.current = setTimeout(() => patch({ ref: part.ref }), 700); return;
    }
    patch(part);
  };
  dropRef.current = (f) => run(() => api.upload(`/api/cards/${id}/attachments`, f));
  const archivable = ['task', 'ann', 'agenda'].includes(c.kind);
  const del = async () => {
    setErr('');
    try { await api.del(`/api/cards/${id}`); onClose(); await reload(); } catch (e) { setErr(errMsg(e)); }
  };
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
              <RichNote value={note} onChange={setNote} onCommit={(v: string) => patch({ note: v })} />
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
                  onMove={(s, dir) => { const ids = (c.subtasks || []).map((x) => x.id); const i = ids.indexOf(Number(s.id)); const j = i + dir; const a = ids[i]; const b = ids[j]; if (a === undefined || b === undefined) return; ids[i] = b; ids[j] = a; run(() => api.put(`/api/cards/${id}/subtasks/order`, { ids })); }} />
              </div>
            )}

            <Attachments c={c} id={id} run={run} />

            <Comments c={c} id={id} run={run} />

            {c.kind === 'task' && <History c={c} run={run} />}
          </div>

          <div style={{ flex: '1 1 270px', minWidth: 0 }}>
            <CardFields kind={c.kind} v={c} onChange={onField}
              onManageRubrics={() => { setView('infos'); onClose(); }} />
            {c.kind === 'agenda' && (
              <div style={{ marginTop: 22 }}><button className="ib txt" style={{ minHeight: 44 }} disabled={c.converted} onClick={() => run(async () => { await api.post(`/api/cards/${id}/convert`); })}><Icon n="arrowRight" size={18} />{c.converted ? 'Aufgabe bereits angelegt' : 'Als Aufgabe anlegen'}</button></div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
