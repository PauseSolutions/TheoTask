import { api } from '../api.js';
import { useApp, Chip, Who, FilesChip, Empty } from '../ctx.jsx';
import { BLUE, TEAL, today } from '../util.js';

export default function Agenda() {
  const { cards, reload, openCard, openNew, setView } = useApp();
  const all = cards.filter((c) => c.kind === 'agenda');
  const open = all.filter((c) => !c.archived);
  const done = all.length - open.length;
  const act = async (fn) => { await fn(); await reload(); };

  return (
    <>
      <div className="card row" style={{ padding: '16px 20px', gap: 28 }}>
        <div><div className="muted small" style={{ fontWeight: 600 }}>Offen</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{open.length}</div></div>
        <div><div className="muted small" style={{ fontWeight: 600 }}>Besprochen</div><div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{done}</div></div>
        <div style={{ flex: 1 }} />
        <button className="btn pri" onClick={() => openNew('agenda')}>+ Punkt hinzufügen</button>
      </div>
      {open.length === 0 && <Empty>Keine offenen Punkte für die nächste Besprechung.</Empty>}
      <div className="col" style={{ gap: 10 }}>
        {open.map((c) => (
          <div key={c.id} className="card row" style={{ padding: '14px 18px', gap: 16 }}>
            <div style={{ flex: '1 1 340px', minWidth: 0 }}>
              <button className="t" style={{ fontWeight: 500 }} onClick={() => openCard(c.id)}>{c.title}</button>
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <Who ids={c.person_ids} />
                {c.ref && <Chip c={BLUE}>{c.ref}</Chip>}
                {c.converted && <Chip c={TEAL}>Aufgabe angelegt</Chip>}
                <FilesChip n={c.attachment_count} />
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {!c.converted && <button className="btn" onClick={() => act(() => api.post(`/api/cards/${c.id}/convert`))}>Als Aufgabe anlegen</button>}
              <button className="btn" onClick={() => act(() => api.patch(`/api/cards/${c.id}`, { archived: true, done_on: today() }))}>Besprochen</button>
            </div>
          </div>
        ))}
      </div>
      <div><button className="link" onClick={() => setView('archiv')}>Besprochene Punkte im Archiv ansehen · {done}</button></div>
    </>
  );
}
