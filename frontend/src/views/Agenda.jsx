import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Who, FilesChip, Empty, ListSearch } from '../ctx.jsx';
import { cardMatches } from '../util.js';
import { Icon, IconButton } from '../icons.jsx';
import Entry from '../Entry.jsx';
import { RubricFilter, inRubric } from '../RubricUI.jsx';

export default function Agenda() {
  const { cards, people, reload, openCard, openNew, setView, actions, discreet } = useApp();
  const [search, setSearch] = useState('');
  const [rub, setRub] = useState('all');
  const pool = cards.filter((c) => c.kind === 'agenda');
  const all = pool.filter((c) => inRubric(c, rub) && cardMatches(c, search, people, discreet));
  const open = all.filter((c) => !c.archived);
  const done = all.length - open.length;

  return (
    <>
      <ListSearch value={search} onChange={setSearch} placeholder="Besprechungspunkte durchsuchen" />
      <RubricFilter value={rub} onChange={setRub} items={pool} />
      <div className="card row" style={{ padding: '14px 20px', gap: 28 }}>
        <div><div className="muted small" style={{ fontWeight: 600 }}>Offen</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{open.length}</div></div>
        <div><div className="muted small" style={{ fontWeight: 600 }}>Besprochen</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{done}</div></div>
        <div style={{ flex: 1 }} />
        <button className="ib go txt" style={{ minHeight: 44 }} onClick={() => openNew('agenda')}><Icon n="plus" size={20} />Punkt hinzufügen</button>
      </div>
      {open.length === 0 && <Empty>Keine offenen Punkte für die nächste Besprechung.</Empty>}
      <div className="col" style={{ gap: 10 }}>
        {open.map((c) => <Entry key={c.id} c={c} />)}
      </div>
      <div><button className="link" onClick={() => setView('archiv')}>Besprochene Punkte im Archiv ansehen · {done}</button></div>
    </>
  );
}
