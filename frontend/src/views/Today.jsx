import { useState } from 'react';
import { useApp, Chip, Who, personColor } from '../ctx.jsx';
import WhoAmI from '../WhoAmI.jsx';
import Entry from '../Entry.jsx';
import { taskPeople, isHidden, HIDDEN_TITLE } from '../util.js';
import { eventDays } from '../calendar.js';
import { Icon, IconButton } from '../icons.jsx';
import { SnoozeButton, annPresets } from '../dates.jsx';
import { STATUS, WARN, GREY, BLUE, TEAL, PALETTE, today, addDays, diff, fmt, dayLabel, annKey, fileLabel } from '../util.js';

const UNDATED_MAX = 5;
const DAY = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const dayInfo = (iso) => { const d = new Date(iso + 'T12:00:00'); return { wd: DAY[d.getDay()], dn: d.getDate(), mon: d.toLocaleDateString('de-DE', { month: 'short' }) }; };

// Einträge auf Heute sind dieselben wie überall (Entry), in Gruppenkarten ohne eigenen Rahmen

function Tile({ icon, tone, count, label, short, sub, on, hot, onClick }) {
  return (
    <button type="button" className={`tile ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      <span className="tile-ic" style={{ background: tone[0], color: tone[1] }}><Icon n={icon} size={22} /></span>
      <span className="tile-n" style={{ color: hot && count > 0 ? '#8A4200' : '#1C1F23' }}>{count}</span>
      <span className="tile-l"><span className="l-full">{label}</span><span className="l-short">{short || label}</span></span>
      <span className="tile-s">{sub}</span>
    </button>
  );
}

export default function Today() {
  const { cards, people, projects, user, me, setView, openNew, openCard, openFollowUp, discreet, setTaskFilter } = useApp();
  const [tab, setTab] = useState(null);
  const [day, setDay] = useState(0);
  const t = today();
  const h = new Date().getHours();
  const hello = h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
  const name = (user?.username || '').replace(/^./, (c) => c.toUpperCase());
  const pName = (id) => projects.find((p) => p.id === id)?.name;

  const tasks = cards.filter((c) => c.kind === 'task' && !c.archived);
  const byDue = (a, b) => a.due_date.localeCompare(b.due_date);
  // Meine Aufgaben: erledige ich selbst. Nachfassen: gehören anderen, bei denen ich nachhake.
  // Wer gerade dran ist (bei Aufgaben mit Schritten der aktuelle Schritt), bestimmt: meins oder nachfassen
  const isMine = (c) => { const ids = taskPeople(c); return ids.length === 0 || (me && ids.includes(me.id)); };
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

  const tabs = [
    { k: 'mine', icon: 'tasks', tone: mineNow.length ? WARN : TEAL, label: 'Für mich', short: 'Für mich', sub: 'was du selbst erledigst', items: mineNow, hot: true },
    { k: 'follow', icon: 'clock', tone: follow.length ? WARN : TEAL, label: 'Nachfassen', short: 'Nachfassen', sub: 'bei anderen nachhaken', items: follow, hot: true },
    { k: 'ann', icon: 'megaphone', tone: BLUE, label: 'Bekanntmachungen', short: 'Ansagen', sub: 'in den nächsten Tagen', items: annSoon },
    { k: 'wait', icon: 'repeat', tone: PALETTE[4], label: 'Wartet auf Antwort', short: 'Wartet', sub: 'nachgefragt', items: waiting },
  ];
  const active = tabs.find((x) => x.k === (tab || (tabs.find((x2) => x2.items.length) || tabs[0]).k));

  // Aufgaben je Beteiligtem (ohne mich); eine Aufgabe mit zwei Beteiligten steht bei beiden
  const groupByPerson = (list) => {
    const m = new Map();
    for (const c of list) {
      const ids = taskPeople(c).filter((id) => id !== me?.id);
      for (const id of (ids.length ? ids : [0])) m.set(id, [...(m.get(id) || []), c]);
    }
    return [...m.entries()].sort((a, b) => (people.find((p) => p.id === a[0])?.name || '~').localeCompare(people.find((p) => p.id === b[0])?.name || '~', 'de'));
  };

  const render = (c, flat = false) => <Entry key={c.id} c={c} flat={flat} />;

  // Wochenübersicht: Wiedervorlagen und Bekanntmachungen der nächsten sieben Tage
  const week = Array.from({ length: 7 }, (_, n) => {
    const iso = addDays(t, n);
    const items = [
      ...cards.filter((c) => c.kind === 'event' && eventDays(c).includes(iso)).map((c) => ({ c, icon: 'calendar', text: c.title })),
      ...tasks.filter((c) => c.due_date === iso).map((c) => ({ c, icon: 'clock', text: isHidden(c, discreet) ? HIDDEN_TITLE : c.title })),
      ...annOpen.filter((c) => c.announce_date === iso).map((c) => ({ c, icon: 'megaphone', text: c.title })),
    ];
    return { iso, n, items, ...dayInfo(iso) };
  });
  const overdue = tasks.filter((c) => c.due_date && c.due_date < t);
  const sel = week[day];

  if (cards.length === 0) {
    const steps = [
      ['people', 'Personen anlegen', 'Die Ältesten und DAG, damit du sie mit @ oder einem Tipp auf Karten wählen kannst.', 'Personen', () => setView('personen')],
      ['briefcase', 'Projekte anlegen', 'Optional: Bereiche wie Ältestenschaft oder Dienstkomitee, mit oder ohne Enddatum.', 'Projekte', () => setView('projekte')],
      ['tasks', 'Erste Aufgabe erfassen', 'Ein Satz genügt, zum Beispiel „Kontenprüfung @Uwe nächste Woche“.', 'Aufgabe erfassen', () => openNew('task')],
    ];
    return (
      <>
        <section className="hero">
          <Sun />
          <div style={{ position: 'relative', maxWidth: 560 }}>
            <h2 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15 }}>{hello}{name ? `, ${name}` : ''}. Willkommen.</h2>
            <p style={{ marginTop: 10, fontSize: 16, lineHeight: 1.55, opacity: 0.92 }}>Hier ist noch alles leer. In drei Schritten bist du startklar.</p>
          </div>
        </section>
        <div className="row" style={{ gap: 16, alignItems: 'stretch' }}>
          {steps.map(([ic, title, text, cta, go], i) => (
            <section key={title} className="card col" style={{ flex: '1 1 260px', padding: 22, gap: 12 }}>
              <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
                <span className="tile-ic" style={{ background: PALETTE[i][0], color: PALETTE[i][1] }}><Icon n={ic} size={22} /></span>
                <span className="muted small" style={{ fontWeight: 700, letterSpacing: '.06em' }}>SCHRITT {i + 1}</span>
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>{title}</h3>
              <p className="muted" style={{ fontSize: 15, lineHeight: 1.55 }}>{text}</p>
              <button className="ib go txt" style={{ minHeight: 44, alignSelf: 'flex-start', marginTop: 'auto' }} onClick={go}>{cta}<Icon n="arrowRight" size={18} /></button>
            </section>
          ))}
        </div>
      </>
    );
  }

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
              <Tile key={x.k} icon={x.icon} tone={x.tone} count={x.total ?? x.items.length} label={x.label} short={x.short} sub={x.sub} hot={x.hot} on={active.k === x.k} onClick={() => setTab(x.k)} />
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
              : active.items.map(render)}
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

        <aside className="card col" style={{ flex: '1 1 300px', minWidth: 0, padding: '18px 16px 14px', gap: 10 }} aria-label="Diese Woche">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 17, fontWeight: 700 }}>Diese Woche</h2><span className="muted small">Termine, Wiedervorlagen, Ansagen</span></div>
          {overdue.length > 0 && (
            <button type="button" className="wkrow" style={{ background: WARN[0], color: WARN[1] }} onClick={() => { setTab(mineNow.length ? 'mine' : 'follow'); }}>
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
      </div>
    </>
  );
}

// Sonne im Bogen des Hirtenstabs, wie im Logo
function Sun() {
  return (
    <svg viewBox="0 0 120 120" width="260" height="260" aria-hidden="true" style={{ position: 'absolute', right: -20, top: -34, opacity: 0.18, pointerEvents: 'none' }}>
      <circle cx="68" cy="47" r="11" fill="#F5B544" />
      <path d="M44 98V52C44 32 55 22 69 22C85 22 95 33 95 46C95 57 89 64 81 66" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
