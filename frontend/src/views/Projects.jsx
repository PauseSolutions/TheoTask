import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, SectionTitle, Empty } from '../ctx.jsx';
import { TEAL, WARN, GREY, remaining, fmt } from '../util.js';

export default function Projects() {
  const { projects, cards, reload, setView } = useApp();
  const [name, setName] = useState('');
  const [end, setEnd] = useState('');
  const [err, setErr] = useState('');
  const run = async (fn) => { setErr(''); try { await fn(); await reload(); } catch (e) { setErr(e.message); } };
  const use = (p) => cards.filter((c) => c.kind === 'task' && !c.archived && c.project_id === p.id).length;

  const row = (p) => {
    const r = remaining(p.end_date);
    return (
      <div key={p.id} className="card row" style={{ padding: '12px 18px', gap: 14, justifyContent: 'space-between' }}>
        <div style={{ flex: '1 1 300px', minWidth: 0 }}>
          <input className="inp" aria-label="Projektname" defaultValue={p.name} maxLength={80} style={{ minHeight: 44, fontWeight: 600 }}
            onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.name) run(() => api.patch(`/api/projects/${p.id}`, { name: v })); else e.target.value = p.name; }} />
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <label className="row" style={{ gap: 8, fontSize: 14, fontWeight: 600 }}>
              Enddatum
              <input type="date" className="inp" style={{ width: 'auto', minHeight: 40, fontSize: 15 }} value={p.end_date || ''}
                onChange={(e) => run(() => api.patch(`/api/projects/${p.id}`, { end_date: e.target.value || null }))} />
            </label>
            {p.end_date && <button className="link" onClick={() => run(() => api.patch(`/api/projects/${p.id}`, { end_date: null }))}>Enddatum entfernen</button>}
          </div>
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            {r ? <Chip c={r.warn ? WARN : TEAL}>{r.text}</Chip> : <Chip c={GREY}>Ohne Enddatum</Chip>}
            <span className="muted small">{use(p) === 1 ? '1 offene Aufgabe' : `${use(p)} offene Aufgaben`}</span>
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={() => setView('aufgaben')}>Zu den Aufgaben</button>
          <button className="btn" onClick={() => run(() => api.patch(`/api/projects/${p.id}`, { archived: !p.archived }))}>{p.archived ? 'Wiederherstellen' : 'Archivieren'}</button>
        </div>
      </div>
    );
  };

  const active = projects.filter((p) => !p.archived);
  const arch = projects.filter((p) => p.archived);
  return (
    <>
      <form className="card col" style={{ padding: '16px 20px', gap: 12 }} onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) run(async () => { await api.post('/api/projects', { name: n, end_date: end || null }); setName(''); setEnd(''); }); }}>
        <h2 style={{ fontSize: 17, fontWeight: 700 }}>Projekt anlegen</h2>
        <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
          <input className="inp" aria-label="Projektname" placeholder="z. B. Dienstkomitee" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <button className="btn pri" type="submit" style={{ flex: 'none' }}>Anlegen</button>
        </div>
        <label className="row" style={{ gap: 10, fontSize: 14, fontWeight: 600 }}>
          Enddatum (optional)
          <input type="date" className="inp" style={{ width: 'auto', minHeight: 44 }} value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <p className="muted small" style={{ lineHeight: 1.5 }}>Ohne Enddatum läuft ein Projekt dauerhaft, zum Beispiel Ältestenschaft oder Dienstkomitee. Mit Enddatum zeigt TheoTask die Restzeit in Monaten und Tagen. Beides lässt sich jederzeit ändern.</p>
        {err && <div className="err" role="alert">{err}</div>}
      </form>
      {projects.length === 0 && <Empty>Noch keine Projekte. Aufgaben funktionieren auch ohne Projekt.</Empty>}
      {active.length > 0 && <section className="col" style={{ gap: 10 }}><SectionTitle>Aktive Projekte · {active.length}</SectionTitle>{active.map(row)}</section>}
      {arch.length > 0 && <section className="col" style={{ gap: 10 }}><SectionTitle>Archiviert · {arch.length}</SectionTitle>{arch.map(row)}</section>}
    </>
  );
}
