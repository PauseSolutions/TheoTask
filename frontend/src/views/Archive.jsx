import { useState } from 'react';
import { useApp, SectionTitle, Empty, ListSearch } from '../ctx.jsx';
import { cardMatches } from '../util.js';
import Entry from '../Entry.jsx';

export default function Archive() {
  const { cards, people, discreet } = useApp();
  const [search, setSearch] = useState('');
  const groups = [
    ['Erledigte Aufgaben', 'task'],
    ['Angesagte Bekanntmachungen', 'ann'],
    ['Besprochene Punkte', 'agenda'],
  ];
  return (
    <>
      <ListSearch value={search} onChange={setSearch} placeholder="Archiv durchsuchen" />
      {groups.map(([label, kind]) => {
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
