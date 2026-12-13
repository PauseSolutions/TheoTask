import { useApp, Logo, BrandName } from '../ctx.tsx';
import { IconButton } from '../icons.tsx';
import { SEARCH_VIEWS } from '../nav.ts';

// Obere Leiste am Handy
export default function TopBar({ title, onMenu }: { title: string; onMenu: () => void }) {
  const { congregation, discreet, setDiscreet, view, openSearch } = useApp();
  const canSearch = SEARCH_VIEWS.includes(view);
  return (
  <div className="topbar">
    <IconButton icon="menu" label="Menü öffnen" onClick={() => onMenu()} size={24} />
    <Logo size={32} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <div><BrandName name={congregation} size={17} /></div>
      <div className="muted small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
    </div>
    <IconButton icon={discreet ? 'eyeOff' : 'eye'} label={discreet ? 'Vertrauliches ist verborgen. Antippen zum Einblenden' : 'Vertrauliches verbergen'} pressed={discreet} onClick={() => setDiscreet(!discreet)} />
    {canSearch && <IconButton icon="search" label="Suchen" onClick={() => openSearch()} />}
  </div>
  );
}

