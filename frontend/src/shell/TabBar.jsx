import { useApp } from '../ctx.jsx';
import { Icon } from '../icons.jsx';

// Untere Leiste am Handy
export default function TabBar({ counts, onNew, onMenu }) {
  const { view, setView } = useApp();
  return (
  <nav className="tabbar" aria-label="Hauptnavigation">
    {[['heute', 'Heute', 'home'], ['aufgaben', 'Aufgaben', 'tasks']].map(([k, l, ic]) => (
      <button key={k} type="button" className={view === k ? 'on' : ''} aria-current={view === k ? 'page' : undefined} onClick={() => setView(k)}>
        <Icon n={ic} size={24} /><span>{l}</span>{counts[k] > 0 && <b>{counts[k]}</b>}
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

