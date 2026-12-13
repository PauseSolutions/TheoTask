import { useApp } from '../ctx.tsx';
import { Icon } from '../icons.tsx';
import type { ViewKey } from '../appTypes.ts';

// Untere Leiste am Handy
export default function TabBar({ counts, onNew, onMenu }: { counts: Record<string, number>; onNew: () => void; onMenu: () => void }) {
  const { view, setView } = useApp();
  return (
  <nav className="tabbar" aria-label="Hauptnavigation">
    {([['heute', 'Heute', 'home'], ['aufgaben', 'Aufgaben', 'tasks']] as [ViewKey, string, string][]).map(([k, l, ic]) => (
      <button key={k} type="button" className={view === k ? 'on' : ''} aria-current={view === k ? 'page' : undefined} onClick={() => setView(k)}>
        <Icon n={ic} size={24} /><span>{l}</span>{(counts[k] ?? 0) > 0 && <b>{counts[k]}</b>}
      </button>
    ))}
    <button type="button" className="tab-plus" aria-label="Neu erfassen" onClick={onNew}><Icon n="plus" size={28} /></button>
    <button type="button" className={view === 'ann' ? 'on' : ''} aria-current={view === 'ann' ? 'page' : undefined} onClick={() => setView('ann')}>
      <Icon n="megaphone" size={24} /><span>Ansagen</span>{counts.ann > 0 && <b>{counts.ann}</b>}
    </button>
    <button type="button" className={!['heute', 'aufgaben', 'ann'].includes(view) ? 'on' : ''} onClick={() => onMenu()}>
      <Icon n="menu" size={24} /><span>Mehr</span>
    </button>
  </nav>
  );
}

