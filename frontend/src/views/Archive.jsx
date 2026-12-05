import { useApp, Who, SectionTitle, Empty } from '../ctx.jsx';
import { IconButton } from '../icons.jsx';
import { fmt } from '../util.js';

export default function Archive() {
  const { cards, openCard, actions } = useApp();
  const groups = [
    ['Erledigte Aufgaben', 'task', (c) => `Erledigt${c.done_on ? ' ' + fmt(c.done_on) : ''}`],
    ['Angesagte Bekanntmachungen', 'ann', (c) => `Angesagt${c.done_on ? ' ' + fmt(c.done_on) : ''}`],
    ['Besprochene Punkte', 'agenda', (c) => `Besprochen${c.done_on ? ' ' + fmt(c.done_on) : ''}`],
  ];
  return (
    <>
      {groups.map(([label, kind, sub]) => {
        const list = cards.filter((c) => c.kind === kind && c.archived).sort((a, b) => (b.done_on || '').localeCompare(a.done_on || ''));
        return (
          <section key={kind} className="col" style={{ gap: 10 }}>
            <SectionTitle>{label} · {list.length}</SectionTitle>
            {list.length === 0 && <Empty>Noch nichts archiviert.</Empty>}
            {list.map((c) => (
              <div key={c.id} className="card row" style={{ padding: '10px 14px 10px 18px', justifyContent: 'space-between', background: '#FAF9F6', flexWrap: 'nowrap' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <button className="t" style={{ fontSize: 15, color: '#3D434B' }} onClick={() => openCard(c.id)}>{c.title}</button>
                  <div className="muted small" style={{ marginTop: 2 }}>{sub(c)}</div>
                  <div className="row" style={{ gap: 8, marginTop: 6 }}><Who ids={c.person_ids} /></div>
                </div>
                <IconButton icon="undo" label="Wieder öffnen" onClick={() => actions.reopen(c)} />
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}
