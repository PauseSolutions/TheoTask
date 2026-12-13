import type { Card } from '../../../../shared/types.ts';
import { useState } from 'react';
import { useApp } from '../../ctx.tsx';
import { isHidden, HIDDEN_TITLE } from '../../util.ts';
import { eventDays } from '../../calendar.ts';
import { Icon } from '../../icons.tsx';
import { WARN, today, addDays, fmt } from '../../util.ts';
import { dayInfo } from './parts.tsx';

// Diese Woche: Termine, Wiedervorlagen und Ansagen der nächsten sieben Tage, ein Tag lässt sich antippen
export default function WeekPanel({ cards, tasks, annOpen, overdue, onOverdue }: { cards: Card[]; tasks: Card[]; annOpen: Card[]; overdue: Card[]; onOverdue: () => void }) {
  const { openCard, discreet } = useApp();
  const [day, setDay] = useState(0);
  const t = today();
  // Wochenübersicht
  const week = Array.from({ length: 7 }, (_, n) => {
    const iso = addDays(t, n);
    const items = [
      ...cards.filter((c) => c.kind === 'event' && eventDays(c).includes(iso)).map((c) => ({ c, icon: 'calendar', text: c.title })),
      ...tasks.filter((c) => c.due_date === iso).map((c) => ({ c, icon: 'clock', text: isHidden(c, discreet) ? HIDDEN_TITLE : c.title })),
      ...annOpen.filter((c) => c.announce_date === iso).map((c) => ({ c, icon: 'megaphone', text: c.title })),
    ];
    return { iso, n, items, ...dayInfo(iso) };
  });
  const sel = week[day];

  return (
        <aside className="card col" style={{ flex: '1 1 300px', minWidth: 0, padding: '18px 16px 14px', gap: 10 }} aria-label="Diese Woche">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 17, fontWeight: 700 }}>Diese Woche</h2><span className="muted small">Termine, Wiedervorlagen, Ansagen</span></div>
          {overdue.length > 0 && (
            <button type="button" className="wkrow" style={{ background: WARN[0], color: WARN[1] }} onClick={onOverdue}>
              <span className="wkdate" style={{ background: '#fff', color: WARN[1] }}><Icon n="clock" size={18} /></span>
              <span style={{ fontWeight: 700 }}>{overdue.length} überfällig</span>
            </button>
          )}
          <div className="col wkweek" style={{ gap: 6 }}>
            {week.map((d) => (
              <button key={d.iso} type="button" className={`wkrow ${day === d.n ? 'on' : ''}`} aria-pressed={day === d.n} onClick={() => setDay(d.n)}>
                <span className="wkdate" style={d.n === 0 ? { background: '#0E6B73', color: '#fff' } : undefined}><span style={{ fontSize: 11, fontWeight: 700, lineHeight: 1 }}>{d.wd}</span><span style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.1 }}>{d.dn}</span></span>
                <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  {d.items.length === 0
                    ? <span className="muted" style={{ fontSize: 14 }}>{d.n === 0 ? 'Heute frei' : 'Nichts geplant'}</span>
                    : <span style={{ fontSize: 14, fontWeight: 600, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.items[0].text}</span>}
                  {d.items.length > 1 && <span className="muted small">+ {d.items.length - 1} weitere</span>}
                </span>
                {d.items.length > 0 && <span className="chip" style={{ background: d.n === 0 ? '#FFF1E0' : '#E1F0F1', color: d.n === 0 ? '#8A4200' : '#0B5258', minHeight: 24, padding: '0 9px' }}>{d.items.length}</span>}
              </button>
            ))}
          </div>
          {sel.items.length > 0 && (
            <div className="col" style={{ gap: 4, borderTop: '1px solid #EEECE6', paddingTop: 10 }}>
              <div className="lbl" style={{ margin: '2px 4px 4px' }}>{sel.n === 0 ? 'Heute' : fmt(sel.iso)}</div>
              {sel.items.map((it, i) => (
                <button key={i} type="button" className="prow" style={{ justifyContent: 'flex-start', gap: 10 }} onClick={() => openCard(it.c.id)}>
                  <Icon n={it.icon} size={16} style={{ color: '#0B5258' }} /><span style={{ fontSize: 14, lineHeight: 1.35, textAlign: 'left' }}>{it.text}</span>
                </button>
              ))}
            </div>
          )}
        </aside>
  );
}

