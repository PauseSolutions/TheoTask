import { useState } from 'react';
import { useApp, Who, SectionTitle, Empty, ListSearch } from '../ctx.jsx';
import { cardMatches } from '../util.js';
import Entry from '../Entry.jsx';

export default function Archive() {
  const { cards, people, openCard, actions, discreet } = useApp();
  const [search, setSearch] = useState('');
  const groups = [
    ['Erledigte Aufgaben', 'task', (c) => `Erledigt${c.done_on ? ' ' + fmt(c.done_on) : ''}`],
    ['Angesagte Bekanntmachungen', 'ann', (c) => `Angesagt${c.done_on ? ' ' + fmt(c.done_on) : ''}`],
    ['Besprochene Punkte', 'agenda', (c) => `Besprochen${c.done_on ? ' ' + fmt(c.done_on) : ''}`],
  ];
  return (
    <>
      <ListSearch value={search} onChange={setSearch} placeholder="Archiv durchsuchen" />
      {groups.map(([label, kind, sub]) => {
        const list = cards.filter((c) => c.kind === kind && c.archived && cardMatches(c, search, people, discreet)).sort((a, b) => (b.done_on || '').localeCompare(a.done_on || ''));
        return (
          <section key={kind} className="col" style={{ gap: 10 }}>
            <SectionTitle>{label} · {list.length}</SectionTitle>
            {list.length === 0 && <Empty>Noch nichts archiviert.</Empty>}
            {list.map((c) => <Entry key={c.id} c={c} plain />)}
          </section>
        );
      })}
    </>
  );
}
