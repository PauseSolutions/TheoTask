import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Who, Tabs, SectionTitle, Empty, personColor } from '../ctx.jsx';
import { STATUS, fmt } from '../util.js';

const ROLES = [['Ältester', 'Älteste'], ['DAG', 'Dienstamtgehilfen (DAG)'], ['Extern', 'Extern und Sonstige']];

export default function People() {
  const { people, cards, reload, openCard } = useApp();
  const [name, setName] = useState('');
  const [role, setRole] = useState('Ältester');
  const [sel, setSel] = useState(null);
  const [err, setErr] = useState('');

  const run = async (fn) => { setErr(''); try { await fn(); await reload(); } catch (e) { setErr(e.message); } };
  const load = (p) => cards.filter((c) => c.person_ids.includes(p.id) && !c.archived).length;
  const cardsOf = (p) => [
    ['Aufgaben', 'task', (c) => `${STATUS[c.status][0]}${c.due_date ? ' · Wiedervorlage ' + fmt(c.due_date) : ''}`],
    ['Bekanntmachungen', 'ann', (c) => (c.archived ? 'Angesagt' : `Ansage ${c.announce_date ? fmt(c.announce_date) : 'offen'}`)],
    ['Ältestenbesprechung', 'agenda', (c) => (c.archived ? 'Besprochen' : 'Offen')],
    ['Artikel', 'article', () => ''],
  ].map(([label, kind, sub]) => ({ label, sub, items: cards.filter((c) => c.kind === kind && c.person_ids.includes(p.id)) })).filter((g) => g.items.length);

  const row = (p) => {
    const groups = sel === p.id ? cardsOf(p) : [];
    const c = personColor(people, p.id);
    return (
      <div key={p.id} className="card" style={{ padding: '10px 18px' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row" style={{ gap: 12 }}>
            <span className="av" style={{ width: 34, height: 34, fontSize: 14, background: c[0], color: c[1] }}>{p.name[0]}</span>
            <div><div style={{ fontSize: 16, fontWeight: 600 }}>{p.name}</div><div className="muted small">{p.archived ? 'Archiviert, bleibt auf alten Karten sichtbar' : `${load(p)} offene Karten`}</div></div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" onClick={() => setSel(sel === p.id ? null : p.id)}>{sel === p.id ? 'Karten ausblenden' : 'Alle Karten anzeigen'} · {cards.filter((x) => x.person_ids.includes(p.id)).length}</button>
            <button className="btn" onClick={() => run(() => api.patch(`/api/people/${p.id}`, { archived: !p.archived }))}>{p.archived ? 'Wiederherstellen' : 'Archivieren'}</button>
          </div>
        </div>
        {sel === p.id && (
          <div className="col" style={{ marginTop: 14, paddingTop: 6, borderTop: '1px solid #EEECE6', gap: 14 }}>
            {groups.length === 0 && <p className="muted" style={{ fontSize: 15, paddingTop: 8 }}>Keine Karten für diese Person.</p>}
            {groups.map((g) => (
              <div key={g.label}>
                <h3 className="lbl" style={{ margin: '10px 0 6px' }}>{g.label} · {g.items.length}</h3>
                {g.items.map((x) => (
                  <button key={x.id} className="card" onClick={() => openCard(x.id)} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, width: '100%', marginTop: 6, textAlign: 'left', padding: '10px 14px', background: '#FAF9F6' }}>
                    <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{x.title}</span><span className="muted small">{g.sub(x)}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <form className="card col" style={{ padding: '16px 20px', gap: 12 }} onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) run(async () => { await api.post('/api/people', { name: n, role }); setName(''); }); }}>
        <h2 style={{ fontSize: 17, fontWeight: 700 }}>Person anlegen</h2>
        <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
          <input className="inp" aria-label="Name" placeholder="Name oder Kürzel" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <button className="btn pri" type="submit" style={{ flex: 'none' }}>Hinzufügen</button>
        </div>
        <div className="row" style={{ gap: 6 }}><Tabs items={ROLES.map(([k, l]) => ({ key: k, label: k, on: role === k, onClick: () => setRole(k) }))} /></div>
        {err && <div className="err" role="alert">{err}</div>}
      </form>
      {people.length === 0 && <Empty>Noch keine Personen angelegt.</Empty>}
      {ROLES.map(([k, label]) => {
        const list = people.filter((p) => !p.archived && p.role === k);
        return list.length ? <section key={k} className="col" style={{ gap: 10 }}><SectionTitle>{label} · {list.length}</SectionTitle>{list.map(row)}</section> : null;
      })}
      {people.some((p) => p.archived) && <section className="col" style={{ gap: 10 }}><SectionTitle>Archiviert · {people.filter((p) => p.archived).length}</SectionTitle>{people.filter((p) => p.archived).map(row)}</section>}
    </>
  );
}
