import { useState } from 'react';
import type { Card } from '../../../shared/types.ts';
import { useApp, personColor } from '../ctx.tsx';
import WhoAmI from '../WhoAmI.tsx';
import Entry from '../Entry.tsx';
import { taskPeople } from '../util.ts';
import { Icon } from '../icons.tsx';
import { WARN, GREY, BLUE, TEAL, PALETTE, today, diff, annKey, type Tone } from '../util.ts';

const UNDATED_MAX = 5;
import Onboarding from './today/Onboarding.tsx';
import WeekPanel from './today/WeekPanel.tsx';
import { Tile, Sun } from './today/parts.tsx';

export default function Today() {
  const { cards, people, user, me, setView, openFollowUp, setTaskFilter } = useApp();
  const [tab, setTab] = useState<'mine' | 'follow' | 'ann' | 'wait' | null>(null);
  const t = today();
  const h = new Date().getHours();
  const hello = h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
  const name = (user?.username || '').replace(/^./, (c) => c.toUpperCase());

  const tasks = cards.filter((c) => c.kind === 'task' && !c.archived);
  const byDue = (a: Card, b: Card) => (a.due_date ?? '').localeCompare(b.due_date ?? '');
  // Meine Aufgaben: erledige ich selbst. Nachfassen: gehören anderen, bei denen ich nachhake.
  // Wer gerade dran ist (bei Aufgaben mit Schritten der aktuelle Schritt), bestimmt: meins oder nachfassen
  const isMine = (c: Card) => { const ids = taskPeople(c); return ids.length === 0 || (me && ids.includes(me.id)); };
  const dueNow = tasks.filter((c) => c.due_date && c.due_date <= t).sort(byDue);
  const mineNow = dueNow.filter(isMine);
  const follow = dueNow.filter((c) => !isMine(c));
  const waiting = tasks.filter((c) => c.status === 'gefragt' && !isMine(c));
  const annOpen = cards.filter((c) => c.kind === 'ann' && !c.archived).sort((a, b) => annKey(a).localeCompare(annKey(b)));
  const annSoon = annOpen.filter((c) => diff(annKey(c)) <= 3);
  // Offene Aufgaben ohne Datum: nirgends fällig, aber noch zu erledigen. Älteste zuerst, damit nichts liegen bleibt.
  const undated = tasks.filter((c) => !c.due_date).sort((a, b) => a.id - b.id);
  const doneToday = cards.filter((c) => c.archived && c.done_on === t).length;
  const need = mineNow.length + follow.length + annSoon.length;

  type TabKey = 'mine' | 'follow' | 'ann' | 'wait';
  const tabs: { k: TabKey; icon: string; tone: Tone; label: string; short: string; sub: string; items: Card[]; hot?: boolean }[] = [
    { k: 'mine', icon: 'tasks', tone: mineNow.length ? WARN : TEAL, label: 'Für mich', short: 'Für mich', sub: 'was du selbst erledigst', items: mineNow, hot: true },
    { k: 'follow', icon: 'clock', tone: follow.length ? WARN : TEAL, label: 'Nachfassen', short: 'Nachfassen', sub: 'bei anderen nachhaken', items: follow, hot: true },
    { k: 'ann', icon: 'megaphone', tone: BLUE, label: 'Bekanntmachungen', short: 'Ansagen', sub: 'in den nächsten Tagen', items: annSoon },
    { k: 'wait', icon: 'repeat', tone: PALETTE[4] ?? GREY, label: 'Wartet auf Antwort', short: 'Wartet', sub: 'nachgefragt', items: waiting },
  ];
  const active = tabs.find((x) => x.k === (tab || (tabs.find((x2) => x2.items.length) || tabs[0])?.k)) ?? tabs[0]!;

  // Aufgaben je Beteiligtem (ohne mich); eine Aufgabe mit zwei Beteiligten steht bei beiden
  const groupByPerson = (list: Card[]) => {
    const m = new Map<number, Card[]>();
    for (const c of list) {
      const ids = taskPeople(c).filter((id) => id !== me?.id);
      for (const id of (ids.length ? ids : [0])) m.set(id, [...(m.get(id) || []), c]);
    }
    return [...m.entries()].sort((a, b) => (people.find((p) => p.id === a[0])?.name || '~').localeCompare(people.find((p) => p.id === b[0])?.name || '~', 'de'));
  };

  const render = (c: Card, flat = false) => <Entry key={c.id} c={c} flat={flat} />;

  if (cards.length === 0) return <Onboarding hello={hello} name={name} />;

  return (
    <>
      <section className="hero">
        <Sun />
        <div className="row" style={{ position: 'relative', justifyContent: 'space-between', gap: 20, alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, opacity: 0.85 }}>{new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
            <h2 style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15, marginTop: 4 }}>{hello}{name ? `, ${name}` : ''}</h2>
            <p style={{ marginTop: 10, fontSize: 17, lineHeight: 1.5, opacity: 0.95 }}>
              {need === 0 ? 'Heute ist nichts dringend. Gut so.' : need === 1 ? 'Eine Sache braucht heute dich.' : `${need} Dinge brauchen heute dich.`}
              {doneToday > 0 && <span style={{ opacity: 0.85 }}> {doneToday} schon erledigt.</span>}
            </p>
          </div>
        </div>
      </section>

      {!me && people.some((p) => !p.archived) && <WhoAmI />}

      <div className="row" style={{ alignItems: 'flex-start', gap: 20 }}>
        <div className="col" style={{ flex: '2 1 520px', minWidth: 0, gap: 16 }}>
          <div className="tiles">
            {tabs.map((x) => (
              <Tile key={x.k} icon={x.icon} tone={x.tone} count={x.items.length} label={x.label} short={x.short} sub={x.sub} hot={x.hot} on={active.k === x.k} onClick={() => setTab(x.k)} />
            ))}
          </div>
          <div className="col" style={{ gap: 12 }}>
            {(active.k === 'follow' || active.k === 'wait')
              ? groupByPerson(active.items).map(([pid, list]) => {
                const pn = people.find((p) => p.id === pid);
                const col = pid ? personColor(people, pid) : GREY;
                return (
                  <section key={pid} className="grp">
                    <div className="grp-head">
                      <div className="grp-name">
                        <span className="grp-av" style={{ background: col[0], color: col[1] }} aria-hidden="true">{(pn?.name || '?')[0]}</span>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{pn?.name || 'Niemand zugewiesen'}</span>
                        <span className="muted small" style={{ fontWeight: 600 }}>{list.length === 1 ? '1 Aufgabe' : `${list.length} Aufgaben`}</span>
                      </div>
                      {pid > 0 && <button type="button" className="ib txt" style={{ minHeight: 40, padding: '0 14px', flex: 'none' }} onClick={() => openFollowUp(pid)}><Icon n="chat" size={18} />Nachfragen</button>}
                    </div>
                    <div className="grp-body">{list.map((c) => render(c, true))}</div>
                  </section>
                );
              })
              : active.items.map((c) => render(c))}
            {active.items.length === 0 && (
              <div className="card col" style={{ padding: '36px 20px', alignItems: 'center', textAlign: 'center', gap: 10 }}>
                <span style={{ width: 56, height: 56, borderRadius: '50%', background: '#E1F0F1', color: '#0B5258', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="check" size={28} /></span>
                <div style={{ fontSize: 17, fontWeight: 700 }}>Hier ist nichts offen</div>
                <div className="muted" style={{ fontSize: 15 }}>{active.label}: alles im grünen Bereich.</div>
              </div>
            )}
            {active.items.length > 0 && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setView(active.k === 'ann' ? 'ann' : 'aufgaben')}>Alle ansehen</button>}
          </div>

          <section className="col today-undated" style={{ gap: 10 }} aria-label="Aufgaben ohne Datum">
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <h2 className="today-undated-h"><Icon n="list" size={18} />Ohne Datum · {undated.length}</h2>
              {undated.length > 0 && <button type="button" className="link" onClick={() => { setTaskFilter({ noDate: true }); setView('aufgaben'); }}>Alle ansehen</button>}
            </div>
            <p className="muted small" style={{ marginTop: -4 }}>Offene Aufgaben ohne Wiedervorlage. Sie sind noch nicht erledigt, nur nirgends fällig.</p>
            {undated.length === 0 && <div className="card pd-empty"><span>Keine Aufgabe ohne Datum. Alles hat einen Termin.</span></div>}
            {undated.slice(0, UNDATED_MAX).map((c) => render(c))}
            {undated.length > UNDATED_MAX && <button type="button" className="ib txt" style={{ alignSelf: 'flex-start', minHeight: 44 }} onClick={() => { setTaskFilter({ noDate: true }); setView('aufgaben'); }}>Alle {undated.length} ohne Datum anzeigen<Icon n="arrowRight" size={18} /></button>}
          </section>
        </div>

        <WeekPanel cards={cards} tasks={tasks} annOpen={annOpen} overdue={tasks.filter((c) => c.due_date && c.due_date < t)} onOverdue={() => setTab(mineNow.length ? 'mine' : 'follow')} />
      </div>
    </>
  );
}
