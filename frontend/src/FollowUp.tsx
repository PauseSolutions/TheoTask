import { useMemo, useState } from 'react';
import type { Card, FollowupTemplate } from '../../shared/types.ts';
import { api } from './api.ts';
import { useApp } from './ctx.tsx';
import { Icon, IconButton } from './icons.tsx';
import CloseX from './CloseX.tsx';
import { PRESETS } from './dates.tsx';
import { fmtShort, taskPeople, currentStep, isHidden, HIDDEN_TITLE } from './util.ts';

// Titel der Aufgabe, bei Schritten mit dem Schritt, der gerade dran ist
const labelOf = (c: Card) => { const s = currentStep(c); return s ? `${c.title} (Schritt: ${s.title})` : c.title; };

// Nachricht aus der Vorlage: eine Aufgabe oder mehrere, je nach Auswahl
export function buildFollowUp(tpl: FollowupTemplate, { name, ich, list }: { name: string; ich: string; list: Card[] }): string {
  const one = list.length === 1;
  return (one ? tpl.one : tpl.many)
    .split('{name}').join(name)
    .split('{aufgabe}').join(one ? labelOf(list[0] as Card) : '')
    .split('{liste}').join(list.map((c) => `• ${labelOf(c)}`).join('\n'))
    .split('{ich}').join(ich)
    .replace(/\n{3,}/g, '\n\n').trim();
}

// Nachfrage pro Person: alle offenen Aufgaben dieser Person zum Abhaken, die Nachricht passt sich an.
export default function FollowUp({ personId, candidates, onClose }: { personId: number; candidates: number[]; onClose: () => void }) {
  const { people, cards, me, followup, reload, toast, discreet } = useApp();
  const [pid, setPid] = useState(personId);
  const person = people.find((p) => p.id === pid);
  const mine = (c: Card) => c.kind === 'task' && !c.archived && taskPeople(c).includes(pid);
  const tasks = useMemo(() => cards.filter(mine).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999')), [cards, pid]); // eslint-disable-line react-hooks/exhaustive-deps
  const [off, setOff] = useState<Record<number, number[]>>({});            // abgewählte Aufgaben je Person
  const [edited, setEdited] = useState<Record<number, string | undefined>>({});      // von Hand geänderte Texte je Person
  const [copied, setCopied] = useState(false);
  const chosen = tasks.filter((c) => !(off[pid] || []).includes(c.id));
  const auto = chosen.length && followup ? buildFollowUp(followup, { name: person?.name || '', ich: me?.name || '', list: chosen }) : '';
  const text = edited[pid] ?? auto;

  const toggle = (id: number) => setOff({ ...off, [pid]: (off[pid] || []).includes(id) ? (off[pid] || []).filter((x) => x !== id) : [...(off[pid] || []), id] });
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* Text ist markierbar */ } };
  async function markAsked(date: string) {
    await Promise.all(chosen.map((c) => api.patch(`/api/cards/${c.id}`, { status: 'gefragt', due_date: date })));
    await reload(); onClose();
    toast({ text: `${chosen.length === 1 ? '1 Aufgabe' : `${chosen.length} Aufgaben`} als nachgefragt vermerkt, Wiedervorlage ${fmtShort(date)}` });
  }

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <CloseX onClick={onClose} />
      <div className="dialog" role="dialog" aria-label="Nachfragen" style={{ maxWidth: 660 }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', marginBottom: 8 }}>
          <div><h2 style={{ fontSize: 20, fontWeight: 700 }}>Nachfragen bei {person?.name}</h2>
            <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>Wie stehen seine Aufgaben? Wähle, wonach du fragst.</p></div>
          <IconButton icon="x" label="Schließen (Esc)" tone="flat" onClick={onClose} />
        </div>
        {candidates.length > 1 && (
          <div className="row" style={{ gap: 6, marginBottom: 8 }}>
            {candidates.map((id) => <button key={id} type="button" className={`tab ${id === pid ? 'tabon' : ''}`} onClick={() => setPid(id)}>{people.find((p) => p.id === id)?.name}</button>)}
          </div>
        )}
        {tasks.length === 0 && <p className="muted" style={{ margin: '12px 0' }}>{person?.name} hat keine offenen Aufgaben.</p>}
        <div className="col" style={{ gap: 4 }}>
          {tasks.map((c) => {
            const on = !(off[pid] || []).includes(c.id);
            return (
              <label key={c.id} className="row" style={{ gap: 12, flexWrap: 'nowrap', padding: '8px 10px', border: '1px solid #E3E1DA', borderRadius: 12, cursor: 'pointer', background: on ? '#E6F2F3' : '#fff' }}>
                <input type="checkbox" checked={on} onChange={() => toggle(c.id)} style={{ width: 20, height: 20, accentColor: '#0E6B73', flex: 'none' }} />
                <span style={{ minWidth: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{isHidden(c, discreet) ? HIDDEN_TITLE : c.title}</span>
              </label>
            );
          })}
        </div>
        {chosen.length > 0 && (
          <div className="col" style={{ gap: 8, marginTop: 14 }}>
            <textarea className="ta" style={{ minHeight: 190 }} aria-label={`Nachricht an ${person?.name}`} value={text} onChange={(e) => setEdited({ ...edited, [pid]: e.target.value })} />
            {edited[pid] !== undefined && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setEdited({ ...edited, [pid]: undefined })}>Text neu aus der Vorlage erzeugen</button>}
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="ib go txt" style={{ minHeight: 44, padding: '0 18px' }} onClick={copy}><Icon n={copied ? 'check' : 'link'} size={18} />{copied ? 'Kopiert' : 'Kopieren'}</button>
            </div>
            <div className="col" style={{ gap: 6, borderTop: '1px solid #EEECE6', paddingTop: 12 }}>
              <span className="muted small" style={{ fontWeight: 700 }}>Nachgefragt vermerken, nächste Wiedervorlage:</span>
              <div className="row" style={{ gap: 6 }}>
                {PRESETS.follow.map(([label, get]) => <button key={label} type="button" className="tab" onClick={() => markAsked(get())}>{label}</button>)}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
