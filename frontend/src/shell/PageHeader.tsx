import { useApp } from '../ctx.tsx';
import { Icon } from '../icons.tsx';
import { HEADS, SEARCH_VIEWS } from '../nav.ts';

// Titel der Seite und die drei Knöpfe oben rechts (am Handy ausgeblendet)
export default function PageHeader({ onNew }: { onNew: () => void }) {
  const { view, discreet, setDiscreet, openSearch } = useApp();
  const [title, sub] = HEADS[view];
  const canSearch = SEARCH_VIEWS.includes(view);
  return (
    <header className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <div style={{ flex: '1 1 320px', minWidth: 0 }}>
        <h1 className="ttl">{title}</h1>
        <p className="muted" style={{ marginTop: 4, fontSize: 15 }}>{sub}</p>
      </div>
      <div className="row hide-m" style={{ gap: 8, flex: 'none' }}>
        <button className={`ib txt ${discreet ? 'on' : ''}`} aria-pressed={discreet} onClick={() => setDiscreet(!discreet)} title="Vertrauliche Aufgaben in den Listen verbergen (Taste v)"><Icon n={discreet ? 'eyeOff' : 'eye'} size={18} />{discreet ? 'Vertrauliches verborgen' : 'Vertrauliches verbergen'}</button>
        {canSearch && <button className="ib txt" onClick={() => openSearch()} aria-label="Suchen (Taste /)" title="Suchen (Taste /)"><Icon n="search" size={18} />Suchen <span className="kbd" aria-hidden="true">/</span></button>}
        <button className="ib go txt" style={{ minHeight: 44, padding: '0 18px' }} onClick={onNew} aria-label="Neu erfassen (Taste n)" title="Neu erfassen (Taste n)"><Icon n="plus" size={20} />Neu erfassen</button>
      </div>
    </header>
  );
}

