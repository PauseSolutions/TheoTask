import { useState, type FormEvent } from 'react';
import { useApp, Who, PersonPicker } from './ctx.tsx';
import { Icon, IconButton } from './icons.tsx';
import { Popover } from './dates.tsx';

// Schritte einer Aufgabe: der nächste Schritt ist erst dran, wenn der vorherige erledigt ist. Jeder Schritt hat eine oder mehrere Personen.
// Derselbe Editor arbeitet direkt am Server (geöffnete Karte) und mit vorgemerkten Schritten (beim Anlegen, dann ohne Abhaken).
// Ein Schritt: gespeicherte haben eine Zahl als id, vorgemerkte (beim Anlegen) einen Text
export interface Step { id: number | string; title: string; done: boolean; person_ids: number[] }

export default function StepsEditor({ steps, onAdd, onUpdate, onToggle, onDelete, onMove, staged = false }: {
  steps: Step[]; staged?: boolean;
  onAdd: (title: string, personIds: number[]) => void;
  onUpdate: (s: Step, part: { title?: string; person_ids?: number[] }) => void;
  onToggle?: (s: Step) => void;
  onDelete: (s: Step) => void;
  onMove: (s: Step, dir: number) => void;
}) {
  const { people } = useApp();
  const [title, setTitle] = useState('');
  const [who, setWho] = useState<number[]>([]);
  const cur = steps.findIndex((s) => !s.done);
  const doneCount = steps.filter((s) => s.done).length;
  const name = (id: number) => people.find((p) => p.id === id)?.name;

  const add = (e?: FormEvent) => {
    e?.preventDefault();
    const t = title.trim();
    if (!t) return;
    onAdd(t, who);
    setTitle(''); // die Personen bleiben gewählt: oft folgt ein Schritt für dieselbe Person
  };

  return (
    <div className="steps">
      {steps.length > 0 && (
        <div className="steps-head">
          <span className="muted small">{staged ? `${steps.length} ${steps.length === 1 ? 'Schritt' : 'Schritte'}` : `${doneCount} von ${steps.length} erledigt`}</span>
          <div className="steps-bar" aria-hidden="true"><span style={{ width: `${steps.length ? (doneCount / steps.length) * 100 : 0}%` }} /></div>
        </div>
      )}
      <ol className="steps-list">
        {steps.map((s, i) => {
          const state = s.done ? 'done' : i === cur ? 'cur' : 'wait';
          return (
            <li key={s.id} className={`step ${state}`}>
              <button type="button" className="step-dot" disabled={staged || state === 'wait'} aria-label={s.done ? `Schritt ${i + 1} wieder öffnen` : state === 'cur' ? `Schritt ${i + 1} erledigt` : `Schritt ${i + 1}: erst die vorherigen erledigen`}
                title={state === 'wait' ? 'Erst die vorherigen Schritte erledigen' : s.done ? 'Wieder öffnen' : 'Als erledigt abhaken'} onClick={() => onToggle?.(s)}>
                {s.done ? <Icon n="check" size={18} /> : state === 'wait' ? <Icon n="lock" size={15} /> : i + 1}
              </button>
              <div className="step-main">
                <div key={`${s.id}-${s.title}`} className="step-title" contentEditable suppressContentEditableWarning role="textbox" aria-label={`Schritt ${i + 1}`}
                  onBlur={(e) => { const v = e.currentTarget.textContent.trim().slice(0, 500); if (v && v !== s.title) onUpdate(s, { title: v }); else e.currentTarget.textContent = s.title; }}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
                  onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s*\n\s*/g, ' ')); }}>{s.title}</div>
                <div className="step-meta">
                  <Who ids={s.person_ids} />
                  <Popover align="left" trigger={({ toggle, open }) => (
                    <button type="button" className={`step-who ${open ? 'on' : ''}`} onClick={toggle} aria-label={`Personen für Schritt ${i + 1} wählen`}>
                      <Icon n="user" size={14} />{s.person_ids.length ? 'ändern' : 'Person wählen'}
                    </button>
                  )}>
                    {() => <div style={{ padding: 6, minWidth: 220 }}><PersonPicker inline value={s.person_ids} onChange={(ids) => onUpdate(s, { person_ids: ids })} /></div>}
                  </Popover>
                </div>
              </div>
              <div className="step-acts">
                {!s.done && i > doneCount && <IconButton icon="chevU" label="Nach oben" tone="flat" size={18} onClick={() => onMove(s, -1)} />}
                {!s.done && i < steps.length - 1 && <IconButton icon="chevD" label="Nach unten" tone="flat" size={18} onClick={() => onMove(s, 1)} />}
                <IconButton icon="trash" label="Schritt entfernen" tone="flat" size={18} onClick={() => onDelete(s)} />
              </div>
            </li>
          );
        })}
      </ol>
      {steps.length > 0 && cur === -1 && !staged && <p className="steps-all"><Icon n="check" size={16} />Alle Schritte erledigt, die Aufgabe ist abgeschlossen.</p>}
      <form className="step-add" onSubmit={add}>
        <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
          <input className="inp" aria-label="Neuer Schritt" placeholder={steps.length ? 'Nächsten Schritt hinzufügen …' : 'Ersten Schritt hinzufügen …'} value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} />
          <button type="submit" className="ib go" aria-label="Schritt hinzufügen" disabled={!title.trim()} style={{ flex: 'none' }}><Icon n="plus" size={20} /></button>
        </div>
        {title.trim() && ( // Namen erst zeigen, wenn ein Schritt getippt wird
          <div className="col" style={{ gap: 6 }}>
            <span className="muted small" style={{ fontWeight: 700 }}>Wer ist bei diesem Schritt dran?{who.length ? ` ${who.map(name).join(', ')}` : ''}</span>
            <PersonPicker value={who} onChange={setWho} />
          </div>
        )}
      </form>
    </div>
  );
}
