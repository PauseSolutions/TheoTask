import { useApp, Logo, BrandName } from '../ctx.tsx';
import { Icon, IconButton } from '../icons.tsx';
import { Popover } from '../dates.tsx';
import type { ViewKey } from '../appTypes.ts';
import { NAV } from '../nav.ts';

// Seitenmenü (am Handy ausklappbar)
export default function Sidebar({ open, onClose, counts }: { open: boolean; onClose: () => void; counts: Record<string, number> }) {
  const { congregation, user, view, setView, logout } = useApp();
  const navOn = (k: ViewKey) => view === k || (k === 'projekte' && (view === 'projekt' || view === 'projekttermine'));
  return (
    <>
    {open && <div className="scrim" onClick={() => onClose()} aria-hidden="true" />}
    <aside id="seitenmenue" className={`side ${open ? 'open' : ''}`}>
      <div className="row" style={{ padding: '0 12px 18px', gap: 12, flexWrap: 'nowrap' }}>
        <Logo size={40} />
        <div>
          <div><BrandName name={congregation} size={20} /></div>
          <div className="muted small" style={{ marginTop: 4 }}>Cockpit</div>
        </div>
      </div>
      {NAV.map(([k, label, icon, sep, nocount]) => (
        <div key={k}>
          {sep && <div className="sep">{sep}</div>}
          <button className={`nav ${navOn(k) ? 'navon' : ''}`} onClick={() => { setView(k); onClose(); }}>
            <span className="navi"><Icon n={icon} size={20} />{label}</span>
            {!nocount && counts[k] > 0 && (
              <span className="chip" style={{ minHeight: 22, padding: '0 8px', background: navOn(k) ? '#fff' : '#ECEBE6', color: navOn(k) ? '#0B5258' : '#3D434B' }}>{counts[k]}</span>
            )}
          </button>
        </div>
      ))}
      <div style={{ flex: 1 }} />
      <div className="usermenu">
        <Popover align="left" up trigger={({ toggle, open }) => (
          <button type="button" className={`ubtn ${view === 'konto' ? 'on' : ''}`} aria-expanded={open} aria-haspopup="menu" onClick={toggle}>
            <span className="uav" aria-hidden="true">{(user.username[0] || '?').toUpperCase()}</span>
            <span style={{ minWidth: 0, textAlign: 'left' }}>
              <strong style={{ display: 'block', fontSize: 15, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.username.replace(/^./, (c) => c.toUpperCase())}</strong>
              <span className="muted small">Mein Konto</span>
            </span>
            <Icon n="chevU" size={16} style={{ marginLeft: 'auto', color: '#5A616B', transform: open ? 'rotate(180deg)' : 'none' }} />
          </button>
        )}>
          {({ close }) => (
            <div className="col" role="menu" style={{ gap: 2 }}>
              <button type="button" role="menuitem" className="prow" style={{ justifyContent: 'flex-start', gap: 12 }} onClick={() => { close(); setView('konto'); onClose(); }}><Icon n="lock" size={18} />Passwort ändern</button>
              <button type="button" role="menuitem" className="prow" style={{ justifyContent: 'flex-start', gap: 12 }} onClick={() => { close(); logout(); }}><Icon n="logout" size={18} />Abmelden</button>
            </div>
          )}
        </Popover>
        <IconButton icon="logout" label="Abmelden" onClick={logout} />
      </div>
    </aside>
    </>
  );
}

