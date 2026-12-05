import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { useApp, PersonPicker, Chip } from './ctx.jsx';
import { Icon, IconButton } from './icons.jsx';
import { DateField, PRESETS } from './dates.jsx';
import { parseQuick } from './quick.js';
import { fmt, rel, diff, TEAL, BLUE, GREY } from './util.js';

const TYPES = [['task', 'Aufgabe', 'tasks'], ['ann', 'Bekanntmachung', 'megaphone'], ['agenda', 'Agenda', 'meeting'], ['article', 'Artikel', 'book'], ['info', 'Info', 'folder']];
const VIEW_FOR = { task: 'aufgaben', ann: 'ann', agenda: 'agenda', article: 'themen', info: 'infos' };
const NAME = { task: 'Aufgabe', ann: 'Bekanntmachung', agenda: 'Agendapunkt', article: 'Artikel', info: 'Info' };

// Erfassung in einer Zeile: Text tippen, @Person, #Projekt, Datum in Worten, Enter.
export default function NewModal({ initial, onClose }) {
  const { people, projects, reload, setView, openCard, toast } = useApp();
  const [type, setType] = useState(initial);
  const [text, setText] = useState('');
  const [who, setWho] = useState([]);
  const [date, setDate] = useState(null);
  const [dateTouched, setDateTouched] = useState(false);
  const [project, setProject] = useState(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);

  const parsed = useMemo(() => parseQuick(text, people, projects), [text, people, projects]);
  const hasDate = type === 'task' || type === 'ann';
  const effDate = hasDate ? (dateTouched ? date : parsed.date) : null;
  const effWho = type === 'info' ? [] : [...new Set([...parsed.personIds, ...who])];
  const effProject = type === 'task' ? (project ?? parsed.projectId) : null;
  const title = type === 'article' || type === 'info' ? text.trim() : parsed.title;
  const activeProjects = projects.filter((p) => !p.archived);

  async function save() {
    if (!title) return;
    setBusy(true); setErr('');
    try {
      const body = { kind: type, title, person_ids: effWho };
      if (type === 'task') { body.project_id = effProject; if (effDate) body.due_date = effDate; }
      if (type === 'ann' && effDate) body.announce_date = effDate;
      if (type === 'article' && /^https?:\/\//.test(title)) body.url = title;
      const card = await api.post('/api/cards', body);
      await reload();
      onClose();
      toast({ text: `${NAME[type]} angelegt`, action: 'Öffnen', onAction: () => { setView(VIEW_FOR[type]); openCard(card.id); } });
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); }
    if (e.key === 'Escape') onClose();
  };

  return (
    <div className="overlay" style={{ zIndex: 30 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog sm col" style={{ gap: 14, marginTop: 40, padding: 18 }} role="dialog" aria-label="Neu erfassen" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <div className="seg types" role="tablist" aria-label="Art der Karte" style={{ maxWidth: 'calc(100% - 52px)' }}>
            {TYPES.map(([k, l, ic]) => (
              <button key={k} type="button" role="tab" aria-selected={type === k} aria-label={l} title={l} className={type === k ? 'on' : ''} onClick={() => { setType(k); ref.current?.focus(); }}>
                <Icon n={ic} size={18} /><span>{l}</span>
              </button>
            ))}
          </div>
          <IconButton icon="x" label="Schließen (Esc)" onClick={onClose} tone="flat" />
        </div>

        <div className="col" style={{ gap: 6 }}>
          <input ref={ref} className="inp" style={{ fontSize: 18, minHeight: 56 }} aria-label="Titel" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey}
            placeholder={type === 'article' ? 'Link von wol.jw.org oder jw.org einfügen' : type === 'info' ? 'Name der Info' : 'Was gibt’s? z. B. Hirtenbesuch Fam. K. @Björn morgen'} />
          {(type === 'task' || type === 'ann' || type === 'agenda') && (
            <div className="muted small" style={{ lineHeight: 1.6 }}>
              <b>@</b>Person · {type === 'task' && <><b>#</b>Projekt · </>}<b>heute</b>, <b>morgen</b>, <b>Freitag</b>, <b>in 3 Tagen</b>, <b>24.12.</b> · <span className="kbd">Enter</span> speichert
            </div>
          )}
        </div>

        {(effWho.length > 0 || effProject || effDate) && (
          <div className="row" style={{ gap: 8 }} aria-live="polite">
            {effWho.map((id) => { const p = people.find((x) => x.id === id); return p && <Chip key={id} c={BLUE}><Icon n="user" size={14} />{p.name}</Chip>; })}
            {effProject && <Chip c={TEAL}><Icon n="briefcase" size={14} />{projects.find((p) => p.id === effProject)?.name}</Chip>}
            {effDate && <Chip c={diff(effDate) < 0 ? GREY : TEAL}><Icon n="calendar" size={14} />{fmt(effDate)} · {rel(diff(effDate))}</Chip>}
          </div>
        )}

        {hasDate && !more && (
          <DateField value={effDate} onChange={(v) => { setDate(v); setDateTouched(true); }} presets={type === 'ann' ? PRESETS.ann : PRESETS.follow} />
        )}
        {type !== 'info' && (
          <div>
            <button type="button" className="link" onClick={() => setMore(!more)} aria-expanded={more}>{more ? 'Weniger' : 'Beteiligte und Projekt wählen'}</button>
            {more && (
              <div className="col" style={{ gap: 14, marginTop: 10 }}>
                <div><div className="lbl">Beteiligte</div><PersonPicker value={effWho} onChange={(ids) => setWho(ids)} /></div>
                {type === 'task' && activeProjects.length > 0 && (
                  <div><div className="lbl">Projekt</div>
                    <div className="row" style={{ gap: 6 }}>
                      {activeProjects.map((p) => <button key={p.id} type="button" className={`tab ${effProject === p.id ? 'tabon' : ''}`} onClick={() => setProject(effProject === p.id ? 0 : p.id)}>{p.name}</button>)}
                    </div></div>
                )}
              </div>
            )}
          </div>
        )}
        {err && <div className="err" role="alert">{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="ib go txt" style={{ minHeight: 48, padding: '0 22px', fontSize: 15 }} disabled={busy || !title} onClick={save}><Icon n="check" size={20} />Speichern</button>
        </div>
      </div>
    </div>
  );
}
