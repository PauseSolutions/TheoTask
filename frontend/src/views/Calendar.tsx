import { useMemo, useRef, useState, type TouchEvent } from 'react';
import { useApp } from '../ctx.tsx';
import { Icon, IconButton } from '../icons.tsx';
import { today, fmt } from '../util.ts';
import { WEEKDAYS, monthGrid, ymOf, ymAdd, monthTitle, calendarItems, eventDayInfo, spanDays, KIND_LABEL, type CalendarItem, type CalendarTypes } from '../calendar.ts';

// Farben und Beschriftung je Art: Termine rot, Bekanntmachungen blau, Aufgaben grün (wie überall in der App)
interface KindLook { label: string; icon: string; color: string; bg: string }
const K: Record<keyof CalendarTypes, KindLook> = {
  project: { label: 'Projekte', icon: 'briefcase', color: '#6B4FA0', bg: '#EFEAF8' },
  event: { label: 'Termine', icon: 'calendar', color: '#A3365C', bg: '#FBE6EE' },
  ann: { label: 'Ansagen', icon: 'megaphone', color: '#1F4E9E', bg: '#E8EFFC' },
  task: { label: 'Aufgaben', icon: 'tasks', color: '#0E6B73', bg: '#E1F0F1' },
};
const STORE = 'theotask.calendarTypes';
const STORE_PROJECT = 'theotask.projectCalendarTypes';
const MAX_PILLS = 3;

const dayLong = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

// Großer Monatskalender: Termine (ganztägig, auch mehrere Tage), Aufgaben (Wiedervorlage) und Bekanntmachungen (Ansage am).
// Ein Tipp auf einen Tag zeigt rechts bzw. darunter alles an diesem Tag und legt dort einen Termin an.
export default function Calendar() {
  const app = useApp();
  // Mit Projektnummer in der Adresse (/#/kalender/7): Kalender nur mit diesem Projekt
  const projectId = app.view === 'kalender' && app.viewParam ? app.viewParam : null;
  const project = projectId ? app.projects.find((x) => x.id === projectId) : null;
  const { people, openCard, openNew, discreet, setView } = app;
  // Auf der Projektseite: nur das, was zu diesem Projekt gehört (Zeitraum, Termine, Aufgaben), keine Bekanntmachungen
  const cards = useMemo(() => (projectId ? app.cards.filter((c) => c.project_id === projectId) : app.cards), [app.cards, projectId]);
  const projects = useMemo(() => (projectId ? app.projects.filter((p) => p.id === projectId) : app.projects), [app.projects, projectId]);
  const kinds = (Object.entries(K) as [keyof CalendarTypes, KindLook][]).filter(([k]) => !(projectId && k === 'ann')).map(([k, v]): [keyof CalendarTypes, KindLook] => [k, projectId && k === 'project' ? { ...v, label: 'Zeitraum' } : v]);
  const openItem = (it: CalendarItem) => (it.kind === 'project' ? setView('projekt', it.project.id) : openCard(it.c.id));
  const t = today();
  const store = projectId ? STORE_PROJECT : STORE;
  const [ym, setYm] = useState(ymOf(t));
  const [sel, setSel] = useState(t);
  const [types, setTypes] = useState<CalendarTypes>(() => { try { return { project: true, event: true, ann: true, task: true, ...JSON.parse(localStorage.getItem(store) || '{}') }; } catch { return { project: true, event: true, ann: true, task: true }; } });
  const setType = (k: keyof CalendarTypes) => setTypes((o) => { const n = { ...o, [k]: !o[k] }; try { localStorage.setItem(store, JSON.stringify(n)); } catch { /* egal */ } return n; });

  const grid = useMemo(() => monthGrid(ym), [ym]);
  const items = useMemo(() => calendarItems(cards, { types, discreet, projects }), [cards, types, discreet, projects]);

  const go = (n: number) => { const next = ymAdd(ym, n); setYm(next); setSel(next === ymOf(t) ? t : `${next}-01`); };
  const toToday = () => { setYm(ymOf(t)); setSel(t); };
  const pick = (d: string) => { setSel(d); if (ymOf(d) !== ym) setYm(ymOf(d)); };

  // Am Handy: seitlich wischen wechselt den Monat
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => { const p = e.touches[0]; if (p) touch.current = { x: p.clientX, y: p.clientY }; };
  const onTouchEnd = (e: TouchEvent) => {
    const s = touch.current; touch.current = null; const p = e.changedTouches[0]; if (!s || !p) return;
    const dx = p.clientX - s.x; const dy = p.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) go(dx < 0 ? 1 : -1);
  };

  const dayItems = items.get(sel) || [];
  const nameOf = (id: number) => people.find((p) => p.id === id)?.name;
  const meta = (it: CalendarItem) => {
    if (it.kind === 'project') {
      const sp = it.span; const parts = ['Projekt'];
      if (sp.start === sp.end) parts.push(sp.hasStart ? 'Beginn' : 'Ende');
      else if (sel === sp.start) parts.push('Beginn');
      else if (sel === sp.end) parts.push('Ende');
      else { const days = spanDays(sp); parts.push(`Tag ${days.indexOf(sel) + 1} von ${days.length}`); }
      return parts.join(' · ');
    }
    const c = it.c;
    const parts = [KIND_LABEL[it.kind]];
    if (it.kind === 'event') { const i = eventDayInfo(c, sel); if (i.total > 1) parts.push(`Tag ${i.index + 1} von ${i.total}`); }
    const who = (c.person_ids || []).map(nameOf).filter(Boolean);
    if (who.length) parts.push(who.join(', '));
    const pr = c.project_id && projects.find((p) => p.id === c.project_id);
    if (pr) parts.push(pr.name);
    return parts.join(' · ');
  };

  return (
    <div className="mc-wrap">
      {app.projects.some((x) => !x.archived) && (
        <div className="mc-projects" role="group" aria-label="Projekt wählen">
          <button type="button" className={`tab ${!projectId ? 'tabon' : ''}`} aria-pressed={!projectId} onClick={() => setView('kalender')}>Alles</button>
          {app.projects.filter((x) => !x.archived || x.id === projectId).map((x) => (
            <button key={x.id} type="button" className={`tab ${projectId === x.id ? 'tabon' : ''}`} aria-pressed={projectId === x.id} onClick={() => setView('kalender', projectId === x.id ? null : x.id)}><Icon n={x.icon || 'briefcase'} size={15} />{x.name}</button>
          ))}
          {project && <button type="button" className="link mc-toproj" onClick={() => setView('projekt', projectId)}>Zum Projekt<Icon n="arrowRight" size={16} /></button>}
        </div>
      )}
      <div className="mc-head">
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <IconButton icon="chevL" label="Vorheriger Monat" onClick={() => go(-1)} />
          <IconButton icon="chevR" label="Nächster Monat" onClick={() => go(1)} />
        </div>
        <h3 className="mc-title" aria-live="polite">{monthTitle(ym)}</h3>
        <button type="button" className="ib txt" style={{ minHeight: 44 }} onClick={toToday} disabled={ym === ymOf(t) && sel === t}>Heute</button>
        <div className="mc-types" role="group" aria-label="Was angezeigt wird">
          {kinds.map(([k, v]) => (
            <button key={k} type="button" className={`mc-type ${types[k] ? 'on' : ''}`} aria-pressed={types[k]} onClick={() => setType(k)}>
              <span className="mc-dot" style={{ background: v.color }} aria-hidden="true" />{v.label}
            </button>
          ))}
        </div>
        <button type="button" className="ib go txt mc-new" style={{ minHeight: 44, padding: '0 18px' }} onClick={() => openNew('event', { event_date: sel, ...(projectId ? { project_id: projectId } : {}) })}><Icon n="plus" size={18} />Termin</button>
      </div>

      <div className="mc-body">
        <section className="mc" aria-label={`Kalender ${monthTitle(ym)}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div className="mc-wds" aria-hidden="true">{WEEKDAYS.map((d) => <div key={d}>{d}</div>)}</div>
          <div className="mc-grid">
            {grid.map((d, i) => {
              const list = items.get(d) || [];
              const kinds = [...new Set(list.map((x) => x.kind))];
              const cls = ['mc-cell', ymOf(d) !== ym ? 'other' : '', d === t ? 'today' : '', d === sel ? 'sel' : '', i % 7 > 4 ? 'we' : ''].join(' ');
              return (
                <div key={d} className={cls} data-date={d} onClick={() => pick(d)}>
                  <div className="mc-top">
                    <button type="button" className="mc-num" aria-label={`${dayLong(d)}${list.length ? `, ${list.length} ${list.length === 1 ? 'Eintrag' : 'Einträge'}` : ''}`} aria-pressed={d === sel} onClick={(e) => { e.stopPropagation(); pick(d); }}>{Number(d.slice(8))}</button>
                  </div>
                  <div className="mc-pills">
                    {list.slice(0, MAX_PILLS).map((it) => (
                      <button key={it.key} type="button" className={`mc-pill k-${it.kind}`} title={`${it.title} (${KIND_LABEL[it.kind]})`} onClick={(e) => { e.stopPropagation(); openItem(it); }}>{it.title}</button>
                    ))}
                    {list.length > MAX_PILLS && <button type="button" className="mc-more" onClick={(e) => { e.stopPropagation(); pick(d); }}>+ {list.length - MAX_PILLS} weitere</button>}
                  </div>
                  {list.length > 0 && <div className="mc-dots" aria-hidden="true">{kinds.map((k) => <span key={k} className="mc-dot" style={{ background: K[k].color }} />)}{list.length > 1 && <b>{list.length}</b>}</div>}
                </div>
              );
            })}
          </div>
        </section>

        <aside className="mc-day card" aria-label={`Der ${fmt(sel)}`}>
          <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
            <div style={{ minWidth: 0 }}>
              <h3 className="mc-day-title">{dayLong(sel)}</h3>
              <span className="muted small">{sel === t ? 'Heute' : dayItems.length === 0 ? 'Frei' : `${dayItems.length} ${dayItems.length === 1 ? 'Eintrag' : 'Einträge'}`}</span>
            </div>
          </div>
          <div className="col" style={{ gap: 4 }}>
            {dayItems.length === 0 && <p className="muted" style={{ fontSize: 15, padding: '6px 2px' }}>An diesem Tag steht nichts an.</p>}
            {dayItems.map((it) => (
              <button key={it.key} type="button" className="mc-row" onClick={() => openItem(it)}>
                <span className="mc-ic" style={{ background: K[it.kind].bg, color: K[it.kind].color }}><Icon n={K[it.kind].icon} size={18} /></span>
                <span className="mc-rt"><b>{it.title}</b><span className="muted small">{meta(it)}</span></span>
              </button>
            ))}
          </div>
          <button type="button" className="ib txt" style={{ minHeight: 44, alignSelf: 'flex-start' }} onClick={() => openNew('event', { event_date: sel, ...(projectId ? { project_id: projectId } : {}) })}><Icon n="plus" size={18} />Termin an diesem Tag</button>
        </aside>
      </div>
    </div>
  );
}
