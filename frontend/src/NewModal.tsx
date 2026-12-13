import CloseX from './CloseX.tsx';
import StepsEditor, { type Step } from './StepsEditor.tsx';
import RichNote from './RichNote.tsx';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import type { CardKind } from '../../shared/types.ts';
import type { NewPreset, ViewKey } from './appTypes.ts';
import { api } from './api.ts';
import { useApp, Chip } from './ctx.tsx';
import { Icon, IconButton } from './icons.tsx';
import CardFields, { Label, type FieldValues } from './CardFields.tsx';
import { FileTile, useFileDrop } from './files.tsx';
import { parseQuick } from './quick.ts';
import { notePlain } from './richtext.ts';
import { fmt, rel, diff, fmtSize, TEAL, BLUE, GREY, nextMeetings, today, errMsg } from './util.ts';

const TYPES: [CardKind, string, string][] = [['task', 'Aufgabe', 'tasks'], ['event', 'Termin', 'calendar'], ['ann', 'Bekanntmachung', 'megaphone'], ['agenda', 'Agenda', 'meeting'], ['article', 'Artikel', 'book'], ['info', 'Info', 'folder']];
const VIEW_FOR: Record<string, ViewKey> = { task: 'aufgaben', event: 'kalender', ann: 'ann', agenda: 'agenda', article: 'themen', info: 'infos' };
const NAME: Record<string, string> = { task: 'Aufgabe', event: 'Termin', ann: 'Bekanntmachung', agenda: 'Agendapunkt', article: 'Artikel', info: 'Info' };
const EMPTY: FieldValues = { person_ids: [], status: 'offen', due_date: null, project_id: null, announce_date: null, event_date: null, event_end: null, url: '', ref: '', rubric_id: null, confidential: false };

// Anlegen mit allen Details im selben Fenster: oben eine Zeile zum Tippen, darunter Beschreibung, Dateien und Felder.
export default function NewModal({ initial, preset = null, onClose }: { initial: CardKind; preset?: NewPreset | null; onClose: () => void }) {
  const { people, projects, reload, setView, openCard, toast, meeting_day: md, me } = useApp();
  const [type, setType] = useState<CardKind>(initial);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  // preset: Vorbelegung von außen, z. B. { event_date } aus dem Kalender oder { project_id } aus einem Projekt
  const [v, setV] = useState<FieldValues>({ ...EMPTY, ...(preset || {}) });
  const [touched, setTouched] = useState<Record<string, boolean>>(() => Object.fromEntries(Object.keys(preset || {}).map((k) => [k, true])));
  const [files, setFiles] = useState<File[]>([]);
  const [steps, setSteps] = useState<Step[]>([]); // vorgemerkte Schritte, gelten nur für Aufgaben
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  // Schließen mit Eingaben fragt nach, damit nichts still verloren geht (auf dem Handy liegt das Kreuz dicht am Titel)
  const [asking, setAsking] = useState(false);

  const parsed = useMemo(() => parseQuick(text, people, projects), [text, people, projects]);
  const plain = type === 'article' || type === 'info' || type === 'event';
  // Was in der Zeile erkannt wurde, gilt, solange man das Feld nicht selbst anfasst
  const eff = {
    ...v,
    person_ids: type === 'info' ? [] : plain ? v.person_ids : (touched.person_ids ? v.person_ids : [...new Set([...(me ? [me.id] : []), ...parsed.personIds, ...v.person_ids])]),
    project_id: type === 'task' ? (touched.project_id ? v.project_id : (parsed.projectId ?? v.project_id)) : (type === 'info' || type === 'event' || type === 'article') ? v.project_id : null,
    event_date: type === 'event' ? (v.event_date || today()) : null,
    event_end: type === 'event' ? v.event_end : null,
    due_date: type === 'task' ? (touched.due_date ? v.due_date : (parsed.date ?? v.due_date)) : null,
    announce_date: type === 'ann' ? (touched.announce_date ? v.announce_date : (parsed.date ?? v.announce_date ?? nextMeetings(md, 1)[0])) : null,
  };
  const link = v.url.trim();
  const title = type === 'article' ? (text.trim() || link) : plain ? text.trim() : parsed.title;
  const change = (part: Partial<FieldValues>) => { setV((o) => ({ ...o, ...part })); setTouched((o) => ({ ...o, ...Object.fromEntries(Object.keys(part).map((k) => [k, true])) })); };

  const dirty = !!(text.trim() || notePlain(note).trim() || files.length || steps.length || v.url.trim());
  const tryClose = () => { if (dirty && !busy) setAsking(true); else onClose(); };

  async function save() {
    if (!title) return;
    setBusy(true); setErr('');
    try {
      const body: Record<string, unknown> = { kind: type, title, note, person_ids: eff.person_ids };
      if (type === 'task') {
        body.confidential = !!eff.confidential; body.project_id = eff.project_id; body.status = eff.status;
        if (eff.due_date) body.due_date = eff.due_date;
        if (eff.status === 'erledigt') { body.archived = true; body.done_on = new Date().toISOString().slice(0, 10); }
      }
      if (type === 'ann') { body.announce_date = eff.announce_date; }
      if (type === 'event') { body.event_date = eff.event_date; if (eff.event_end) body.event_end = eff.event_end; if (eff.project_id) body.project_id = eff.project_id; }
      if (type === 'agenda') body.ref = eff.ref;
      if (type === 'article') { if (link) body.url = link; if (eff.project_id) body.project_id = eff.project_id; }
      if (type === 'info') { body.rubric_id = eff.rubric_id; body.confidential = eff.confidential; if (eff.project_id) body.project_id = eff.project_id; }
      const card = await api.post('/api/cards', body);
      if (type === 'task') for (const s of steps) await api.post(`/api/cards/${card.id}/subtasks`, { title: s.title, person_ids: s.person_ids });
      if (files.length) await api.upload(`/api/cards/${card.id}/attachments`, files);
      await reload();
      onClose();
      toast({ text: `${NAME[type]} angelegt`, action: 'Öffnen', onAction: () => { if (!preset?.project_id) setView(VIEW_FOR[type]); openCard(card.id); } });
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
    if (e.key === 'Escape') tryClose();
  };
  const [dropProps, dropping] = useFileDrop((f) => setFiles((o) => [...o, ...f]));
  const addFiles = (e: ChangeEvent<HTMLInputElement>) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) setFiles((o) => [...o, ...f]); };

  return (
    <div className="overlay" style={{ zIndex: 30 }} onMouseDown={(e) => { if (e.target === e.currentTarget) tryClose(); }}>
      <CloseX onClick={tryClose} />
      <div className={`dialog ${dropping ? 'dropping' : ''}`} role="dialog" aria-label="Neu erfassen" {...dropProps} onKeyDown={(e) => e.key === 'Escape' && tryClose()}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14, gap: 8 }}>
          <div className="seg types" role="tablist" aria-label="Art der Karte" style={{ maxWidth: 'calc(100% - 52px)' }}>
            {TYPES.map(([k, l, ic]) => (
              <button key={k} type="button" role="tab" aria-selected={type === k} aria-label={l} title={l} className={type === k ? 'on' : ''} onClick={() => { setType(k); ref.current?.focus(); }}>
                <Icon n={ic} size={18} /><span>{l}</span>
              </button>
            ))}
          </div>
          <IconButton icon="x" label="Schließen (Esc)" onClick={tryClose} tone="flat" />
        </div>

        <input ref={ref} className="inp" style={{ fontSize: 22, fontWeight: 700, minHeight: 56 }} aria-label="Titel" maxLength={500} value={text} onChange={(e) => { const s = e.target.value; if (type === 'article' && /^https?:\/\/\S+$/.test(s.trim()) && !v.url) { setV((o) => ({ ...o, url: s.trim() })); setText(''); } else setText(s); }} onKeyDown={onKey}
          placeholder={type === 'article' ? 'Titel des Artikels' : type === 'info' ? 'Name der Info oder Notiz' : type === 'event' ? 'Titel des Termins, z. B. Kreiskongress' : 'Was gibt’s? z. B. Hirtenbesuch Fam. K. @Björn morgen'} />
        {type === 'article' && (
          <label className="col" style={{ gap: 6, margin: '12px 0 14px', fontSize: 13, fontWeight: 700, color: '#5A616B', letterSpacing: '.04em', textTransform: 'uppercase' }}>
            <span className="row" style={{ gap: 6 }}><Icon n="link" size={14} />Link</span>
            <input className="inp" style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0, fontSize: 15 }} aria-label="Link" inputMode="url" placeholder="https://wol.jw.org/… oder https://www.jw.org/…" maxLength={2000} value={v.url} onChange={(e) => setV((o) => ({ ...o, url: e.target.value }))} onKeyDown={onKey} />
          </label>
        )}
        <div className="muted small" style={{ lineHeight: 1.7, margin: '6px 0 14px' }}>
          {!plain && <><b>@</b>Person · {type === 'task' && <><b>#</b>Projekt · </>}<b>heute</b>, <b>morgen</b>, <b>Freitag</b>, <b>in 3 Tagen</b>, <b>24.12.</b> werden erkannt · </>}
          <span className="kbd">Enter</span> speichert, alles Weitere darunter ist optional
        </div>

        {(eff.person_ids.length > 0 || eff.project_id || eff.due_date || eff.announce_date) && !plain && (
          <div className="row" style={{ gap: 8, marginBottom: 14 }} aria-live="polite">
            {eff.person_ids.map((id) => { const p = people.find((x) => x.id === id); return p && <Chip key={id} c={BLUE}><Icon n="user" size={14} />{p.name}</Chip>; })}
            {eff.project_id && <Chip c={TEAL}><Icon n="briefcase" size={14} />{projects.find((p) => p.id === eff.project_id)?.name}</Chip>}
            {(eff.due_date || eff.announce_date) && <Chip c={diff(eff.due_date || eff.announce_date || today()) < 0 ? GREY : TEAL}><Icon n="calendar" size={14} />{fmt(eff.due_date || eff.announce_date)} · {rel(diff(eff.due_date || eff.announce_date || today()))}</Chip>}
          </div>
        )}

        <div className="row" style={{ alignItems: 'flex-start', gap: 30 }}>
          <div className="col" style={{ flex: '2 1 380px', minWidth: 0, gap: 22 }}>
            <div>
              <Label icon="edit">{type === 'ann' ? 'Text der Bekanntmachung' : 'Beschreibung und Notizen'}</Label>
              <RichNote value={note} onChange={setNote} />
            </div>
            {type === 'task' && (
              <div>
                <Label icon="list">Schritte (optional)</Label>
                <p className="muted small" style={{ margin: '-4px 0 10px', lineHeight: 1.5 }}>Mehrere Personen nacheinander. Der nächste Schritt ist erst dran, wenn der vorherige erledigt ist.</p>
                <StepsEditor staged steps={steps}
                  onAdd={(title, person_ids) => setSteps((o) => [...o, { id: `n${Date.now()}${Math.random()}`, title, person_ids, done: false }])}
                  onUpdate={(s, part) => setSteps((o) => o.map((x) => (x.id === s.id ? { ...x, ...part } : x)))}
                  onToggle={() => {}}
                  onDelete={(s) => setSteps((o) => o.filter((x) => x.id !== s.id))}
                  onMove={(s, dir) => setSteps((o) => { const i = o.findIndex((x) => x.id === s.id); const j = i + dir; if (j < 0 || j >= o.length) return o; const n = [...o]; [n[i], n[j]] = [n[j], n[i]]; return n; })} />
              </div>
            )}
            <div>
              <Label icon="paperclip">Anhänge</Label>
              {files.map((f, i) => (
                <div key={`${f.name}${i}`} className="row" style={{ justifyContent: 'space-between', gap: 10, padding: '8px 0', borderTop: '1px solid #EEECE6', flexWrap: 'nowrap' }}>
                  <span className="row" style={{ gap: 12, minWidth: 0, flexWrap: 'nowrap' }}>
                    <FileTile name={f.name} mime={f.type} size={38} />
                    <span style={{ minWidth: 0 }}><span style={{ display: 'block', fontSize: 15, fontWeight: 600, overflowWrap: 'anywhere' }}>{f.name}</span><span className="muted small">{fmtSize(f.size)}</span></span>
                  </span>
                  <IconButton icon="x" label="Entfernen" tone="flat" onClick={() => setFiles((o) => o.filter((_, j) => j !== i))} />
                </div>
              ))}
              <label className="ib txt" style={{ minHeight: 44, marginTop: files.length ? 10 : 0, cursor: 'pointer' }}>
                <Icon n="upload" size={18} />Datei anhängen
                <input type="file" multiple onChange={addFiles} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
              </label>
            </div>
          </div>
          <div style={{ flex: '1 1 270px', minWidth: 0 }}>
            <CardFields kind={type} v={eff} onChange={change} />
          </div>
        </div>

        {err && <div className="err" role="alert" style={{ marginTop: 12 }}>{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 22 }}>
          <button type="button" className="ib go txt" style={{ minHeight: 48, padding: '0 24px', fontSize: 15 }} disabled={busy || !title} onClick={save}><Icon n="check" size={20} />Speichern</button>
        </div>
      </div>
      {asking && (
        <div className="overlay" style={{ zIndex: 40 }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAsking(false); } }}>
          <div className="dialog sm" role="alertdialog" aria-label="Noch nicht gespeichert" style={{ marginTop: '20vh' }}>
            <h2 style={{ margin: '0 0 8px', fontSize: 22 }}>Noch nicht gespeichert</h2>
            <p className="muted" style={{ margin: '0 0 20px', lineHeight: 1.5 }}>{title ? `„${title}“ ist noch nicht angelegt.` : 'Deine Eingaben sind noch nicht angelegt.'}</p>
            <div className="col" style={{ gap: 10 }}>
              {title && <button type="button" className="ib go txt" style={{ minHeight: 52, justifyContent: 'center' }} autoFocus disabled={busy} onClick={() => { setAsking(false); save(); }}><Icon n="check" size={20} />Speichern</button>}
              <button type="button" className="ib txt" style={{ minHeight: 52, justifyContent: 'center' }} autoFocus={!title} onClick={() => setAsking(false)}>Weiter bearbeiten</button>
              <button type="button" className="ib txt" style={{ minHeight: 52, justifyContent: 'center', color: '#B3261E' }} onClick={onClose}><Icon n="x" size={18} />Verwerfen</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
