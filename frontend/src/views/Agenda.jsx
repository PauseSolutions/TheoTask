import { api } from '../api.js';
import { useApp, Chip, Who, FilesChip, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import Entry from '../Entry.jsx';

export default function Agenda() {
  const { cards, reload, openCard, openNew, setView, actions } = useApp();
  const all = cards.filter((c) => c.kind === 'agenda');
  const open = all.filter((c) => !c.archived);
  const done = all.length - open.length;

  return (
    <>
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
