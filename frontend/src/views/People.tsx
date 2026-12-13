import { useState } from 'react';
import type { Card, CardKind, Person, Role } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { useApp, SectionTitle, Empty, personColor } from '../ctx.tsx';
import { Icon, IconButton } from '../icons.tsx';
import { STATUS, fmt, isHidden, HIDDEN_TITLE, errMsg } from '../util.ts';

const ROLES: [Role, string][] = [['Ältester', 'Älteste'], ['DAG', 'Dienstamtgehilfen (DAG)'], ['Verkündiger', 'Verkündiger']];

function Role({ value, onChange }: { value: string; onChange: (r: Role) => void }) {
  return (
    <div className="seg" role="group" aria-label="Aufgabe in der Versammlung">
      {ROLES.map(([k]) => <button key={k} type="button" className={value === k ? 'on' : ''} aria-pressed={value === k} onClick={() => onChange(k)}>{k}</button>)}
    </div>
  );
}

export default function People() {
  const { people, cards, reload, openCard, discreet } = useApp();
  const [name, setName] = useState('');
  const [role, setRole] = useState('Ältester');
  const [sel, setSel] = useState<number | null>(null);
  const [err, setErr] = useState('');

  const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); await reload(); return true; } catch (e) { const m = errMsg(e); setErr(m === 'Gibt es schon.' ? 'Diesen Namen gibt es schon.' : m); return false; } };
  const load = (p: Person) => cards.filter((c) => c.person_ids.includes(p.id) && !c.archived).length;
  const cardsOf = (p: Person) => ([
    ['Aufgaben', 'task', (c: Card) => `${STATUS[c.status][0]}${c.due_date ? ' · ' + fmt(c.due_date) : ''}`],
    ['Bekanntmachungen', 'ann', (c: Card) => (c.archived ? 'Angesagt' : `Ansage ${c.announce_date ? fmt(c.announce_date) : 'offen'}`)],
    ['Ältestenbesprechung', 'agenda', (c: Card) => (c.archived ? 'Besprochen' : 'Offen')],
    ['Artikel', 'article', () => ''],
  ] as [string, CardKind, (c: Card) => string][]).map(([label, kind, sub]) => ({ label, sub, items: cards.filter((c) => c.kind === kind && c.person_ids.includes(p.id)) })).filter((g) => g.items.length);

  const row = (p: Person) => {
    const groups = sel === p.id ? cardsOf(p) : [];
    const c = personColor(people, p.id);
    const total = cards.filter((x) => x.person_ids.includes(p.id)).length;
    return (
      <div key={p.id} className="card" style={{ padding: '10px 14px' }}>
        <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <span className="av" style={{ width: 40, height: 40, fontSize: 16, background: c[0], color: c[1] }}>{p.name[0]}</span>
          <div style={{ flex: '1 1 200px', minWidth: 0 }}>
            <input className="ghost" aria-label={`Name von ${p.name}`} defaultValue={p.name} maxLength={80} key={p.name}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = p.name; e.currentTarget.blur(); } }}
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.name) run(() => api.patch(`/api/people/${p.id}`, { name: v })).then((ok) => { if (!ok) e.target.value = p.name; }); else e.target.value = p.name; }} />
            <div className="muted small" style={{ padding: '0 10px' }}>{p.archived ? 'Archiviert, bleibt auf alten Karten sichtbar' : `${load(p)} offene Karten`}</div>
          </div>
          <Role value={p.role} onChange={(r) => run(() => api.patch(`/api/people/${p.id}`, { role: r }))} />
          <div className="acts">
            <IconButton icon="list" label={sel === p.id ? 'Karten ausblenden' : `Alle Karten anzeigen (${total})`} pressed={sel === p.id} onClick={() => setSel(sel === p.id ? null : p.id)} />
            <IconButton icon={p.archived ? 'undo' : 'archive'} label={p.archived ? 'Wiederherstellen' : 'Archivieren'} onClick={() => run(() => api.patch(`/api/people/${p.id}`, { archived: !p.archived }))} />
          </div>
        </div>
        {sel === p.id && (
          <div className="col" style={{ marginTop: 12, paddingTop: 6, borderTop: '1px solid #EEECE6', gap: 14 }}>
            {groups.length === 0 && <p className="muted" style={{ fontSize: 15, paddingTop: 8 }}>Keine Karten für diese Person.</p>}
            {groups.map((g) => (
              <div key={g.label}>
                <h3 className="lbl" style={{ margin: '10px 0 6px' }}>{g.label} · {g.items.length}</h3>
                {g.items.map((x) => (
                  <button key={x.id} className="card" onClick={() => openCard(x.id)} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, width: '100%', marginTop: 6, textAlign: 'left', padding: '10px 14px', background: '#FAF9F6' }}>
                    <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{isHidden(x, discreet) ? HIDDEN_TITLE : x.title}</span><span className="muted small">{g.sub(x)}</span>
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
          <input className="inp" aria-label="Name" placeholder="Name oder Kürzel, dann Enter" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <button className="ib go txt" type="submit" style={{ flex: 'none', minHeight: 48 }} disabled={!name.trim()}><Icon n="plus" size={18} />Hinzufügen</button>
        </div>
        <div className="row" style={{ gap: 10 }}><span className="muted small" style={{ fontWeight: 600 }}>Aufgabe</span><Role value={role} onChange={setRole} /></div>
        {err && <div className="err" role="alert">{err}</div>}
      </form>
      {people.length === 0 && <Empty>Noch keine Personen angelegt.</Empty>}
      {people.length > 0 && <p className="muted small" style={{ marginTop: -8 }}>Klick auf einen Namen zum Umbenennen, Enter speichert. Die Aufgabe in der Versammlung wechselst du mit einem Tipp.</p>}
      {ROLES.map(([k, label]) => {
        const list = people.filter((p) => !p.archived && p.role === k);
        return list.length ? <section key={k} className="col" style={{ gap: 10 }}><SectionTitle>{label} · {list.length}</SectionTitle>{list.map(row)}</section> : null;
      })}
      {people.some((p) => p.archived) && <section className="col" style={{ gap: 10 }}><SectionTitle>Archiviert · {people.filter((p) => p.archived).length}</SectionTitle>{people.filter((p) => p.archived).map(row)}</section>}
    </>
  );
}
