import { api } from '../api.js';
import { useApp, Chip, Who, FilesChip, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { BLUE, TEAL } from '../util.js';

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
        {open.map((c) => (
          <div key={c.id} className="card row" style={{ padding: '12px 14px 12px 18px', gap: 12, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <button className="t" style={{ fontWeight: 500 }} onClick={() => openCard(c.id)}>{c.title}</button>
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <Who ids={c.person_ids} />
                {c.ref && <Chip c={BLUE}><Icon n="book" size={14} />{c.ref}</Chip>}
                {c.converted && <Chip c={TEAL}><Icon n="tasks" size={14} />Aufgabe angelegt</Chip>}
                <FilesChip n={c.attachment_count} />
              </div>
            </div>
            <div className="acts">
              {!c.converted && <IconButton icon="arrowRight" label="Als Aufgabe anlegen" onClick={async () => { await api.post(`/api/cards/${c.id}/convert`); await reload(); }} />}
              <IconButton icon="check" tone="ok" label="Besprochen" onClick={() => actions.finish(c)} />
            </div>
          </div>
        ))}
      </div>
      <div><button className="link" onClick={() => setView('archiv')}>Besprochene Punkte im Archiv ansehen · {done}</button></div>
    </>
  );
}
