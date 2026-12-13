import CloseX from './CloseX.tsx';
import { notePlain } from './richtext.ts';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Card } from '../../shared/types.ts';
import { useApp, Chip } from './ctx.tsx';
import { Icon } from './icons.tsx';
import { STATUS, GREY, fmt, isHidden, HIDDEN_TITLE } from './util.ts';

const KIND = { task: ['tasks', 'Aufgabe'], ann: ['megaphone', 'Bekanntmachung'], agenda: ['meeting', 'Agendapunkt'], article: ['book', 'Artikel'], info: ['folder', 'Info'], event: ['calendar', 'Termin'] };

export default function Search({ onClose }: { onClose: () => void }) {
  const { cards, openCard, discreet } = useApp();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return cards.filter((c) => !c.archived).sort((a, b) => b.id - a.id).slice(0, 8);
    return cards
      .filter((c) => (isHidden(c, discreet) ? '' : `${c.title} ${notePlain(c.note)} ${c.ref} ${c.url}`).toLowerCase().includes(t))
      .sort((a, b) => Number(a.archived) - Number(b.archived) || b.id - a.id)
      .slice(0, 30);
  }, [q, cards, discreet]);

  const go = (c: Card) => { onClose(); openCard(c.id); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter' && results[sel]) go(results[sel]);
    else if (e.key === 'Escape') onClose();
  };

  return (
    <div className="overlay" style={{ zIndex: 50 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <CloseX onClick={onClose} />
      <div className="dialog sm col" role="dialog" aria-label="Suche" style={{ marginTop: 40, padding: 16, gap: 8 }}>
        <div className="row" style={{ gap: 10, flexWrap: 'nowrap', padding: '0 6px' }}>
          <Icon n="search" size={22} style={{ color: '#5A616B' }} />
          <input ref={ref} className="inp" style={{ border: 0, minHeight: 48, fontSize: 17, padding: 0 }} placeholder="Alle Karten durchsuchen …" aria-label="Suche" value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={key} />
          <span className="kbd" aria-hidden="true">Esc</span>
        </div>
        <div className="col" style={{ borderTop: '1px solid #EEECE6', paddingTop: 6 }} role="listbox">
          {!q.trim() && <div className="lbl" style={{ margin: '6px 10px 4px' }}>Zuletzt angelegt</div>}
          {results.length === 0 && <p className="muted" style={{ padding: '14px 10px', fontSize: 15 }}>Nichts gefunden.</p>}
          {results.map((c, i) => {
            const [icon, label] = KIND[c.kind];
            return (
              <button key={c.id} role="option" aria-selected={i === sel} className="prow" onMouseEnter={() => setSel(i)} onClick={() => go(c)} style={{ background: i === sel ? '#E1F0F1' : 'transparent', justifyContent: 'flex-start', gap: 12, padding: '8px 10px', minHeight: 52 }}>
                <Icon n={icon} size={20} style={{ color: '#0B5258' }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{isHidden(c, discreet) ? HIDDEN_TITLE : c.title}</span>
                  <span className="muted small">{label}{c.kind === 'task' ? ` · ${STATUS[c.status][0]}` : ''}{c.due_date ? ` · ${fmt(c.due_date)}` : ''}{c.kind === 'event' && c.event_date ? ` · ${fmt(c.event_date)}${c.event_end ? ` bis ${fmt(c.event_end)}` : ''}` : ''}</span>
                </span>
                {c.archived && <Chip c={GREY}>Archiv</Chip>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
