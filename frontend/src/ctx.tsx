import { createContext, useContext, useState, type CSSProperties, type ReactNode } from 'react';
import type { Person } from '../../shared/types.ts';
import type { AppCtx } from './appTypes.ts';
import { Popover } from './dates.tsx';
import { Icon } from './icons.tsx';
import { PALETTE, GREY, fileLabel, type Tone } from './util.ts';

export const Ctx = createContext<AppCtx | null>(null);
// Alles, was die App weiß und kann: Daten, Aktionen, aktuelle Seite. Nur innerhalb von <Ctx.Provider> (App.tsx) nutzbar.
export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp wird außerhalb der App benutzt.');
  return c;
}

// Name der Versammlung, das letzte Wort in Akzentfarbe (z. B. Musterstadt-Nord)
export function BrandName({ name, size = 20 }: { name: string; size?: number }) {
  const m = String(name || '').match(/^(.*[-\s])([^-\s]+)$/);
  return (
    <span style={{ fontSize: size, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.1 }}>
      {m ? <>{m[1]}<span style={{ color: '#0E6B73' }}>{m[2]}</span></> : <span style={{ color: '#0E6B73' }}>{name}</span>}
    </span>
  );
}

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" style={{ flex: 'none', display: 'block' }}>
      <rect width="120" height="120" rx="30" fill="#0E6B73" />
      <circle cx="68" cy="47" r="10" fill="#F5B544" />
      <path d="M44 98V52C44 32 55 22 69 22C85 22 95 33 95 46C95 57 89 64 81 66" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M30 98H58" stroke="rgba(255,255,255,.5)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export const Chip = ({ c = GREY, children, style }: { c?: Tone; children?: ReactNode; style?: CSSProperties }) => (
  <span className="chip" style={{ background: c[0], color: c[1], ...style }}>{children}</span>
);

export interface TabItem { key?: string | number; label: string; on?: boolean; count?: number; onClick: () => void }
export const Tabs = ({ items }: { items: TabItem[] }) => (
  <>
    {items.map((t) => (
      <button key={t.key ?? t.label} type="button" className={`tab ${t.on ? 'tabon' : ''}`} onClick={t.onClick}>
        {t.label}{t.count !== undefined ? ` · ${t.count}` : ''}
      </button>
    ))}
  </>
);

export function personColor(people: Person[], id: number): Tone {
  const i = people.findIndex((p) => p.id === id);
  if (i < 0 || people[i]?.archived) return GREY;
  return PALETTE[i % PALETTE.length] ?? GREY;
}

export function Who({ ids }: { ids: number[] }) {
  const { people } = useApp();
  return (
    <>
      {ids.map((id) => {
        const p = people.find((x) => x.id === id);
        if (!p) return null;
        const c = personColor(people, id);
        return <Chip key={id} c={c}>{p.name}</Chip>;
      })}
    </>
  );
}

export const FilesChip = ({ n }: { n: number }) =>
  n > 0 ? <span className="chip" style={{ background: '#fff', color: '#3D434B', border: '1px solid #CFCCC1' }}>{fileLabel(n)}</span> : null;

export const Empty = ({ children }: { children?: ReactNode }) => <p className="muted" style={{ fontSize: 15, lineHeight: 1.5 }}>{children}</p>;

export const SectionTitle = ({ children }: { children?: ReactNode }) => (
  <h2 style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#5A616B' }}>{children}</h2>
);

// Reihenfolge der Aufgaben in der Versammlung: Ä (Ältester), DAG, VK (Verkündiger). Fast alles sind Älteste.
type RoleGroup = [role: string, short: string, label: string, tone: Tone];
const ROLE_GROUPS: RoleGroup[] = [['Ältester', 'Ä', 'Älteste', ['#E1F0F1', '#0B5258']], ['DAG', 'DAG', 'Dienstamtgehilfen', ['#E8EFFC', '#1F4E9E']], ['Verkündiger', 'VK', 'Verkündiger', ['#ECEBE6', '#3D434B']]];
const initials = (n: string) => String(n || '?').trim().slice(0, 1).toUpperCase();

function PersonList({ value, onChange, search = '' }: { value: number[]; onChange: (ids: number[]) => void; search?: string }) {
  const { people } = useApp();
  const q = search.trim().toLowerCase();
  const pool = people.filter((p) => (!p.archived || value.includes(p.id)) && (!q || p.name.toLowerCase().includes(q)));
  const known = ROLE_GROUPS.map((g) => g[0]);
  const groups = ([...ROLE_GROUPS, ['', '?', 'Ohne Aufgabe', GREY]] as RoleGroup[])
    .map(([role, short, label, col]) => ({ role, short, label, col, list: pool.filter((p) => (role ? p.role === role : !known.includes(p.role))).sort((x, y) => x.name.localeCompare(y.name, 'de')) }))
    .filter((g) => g.list.length);
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((i) => i !== id) : [...value, id]);
  if (!groups.length) return <p className="muted small" style={{ padding: '10px 8px' }}>{q ? 'Niemand gefunden.' : 'Noch keine Personen angelegt.'}</p>;
  return (
    <div className="pl" role="listbox" aria-multiselectable="true">
      {groups.map((g) => (
        <div key={g.role || 'x'} className="pl-grp">
          <div className="pl-head"><span className="pl-badge" style={{ background: g.col[0], color: g.col[1] }}>{g.short}</span>{g.label}</div>
          {g.list.map((p) => {
            const on = value.includes(p.id);
            return (
              <button key={p.id} type="button" role="option" aria-selected={on} className={`pl-row ${on ? 'on' : ''}`} onClick={() => toggle(p.id)}>
                <span className="pl-av" aria-hidden="true">{initials(p.name)}</span>
                <span className="pl-name">{p.name}</span>
                <span className="pl-check" aria-hidden="true">{on && <Icon n="check" size={16} />}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// Personen wählen als Aufklappliste, nach Ä, DAG, VK geordnet; gewählte stehen als Chips im Feld.
// inline: nur die Liste, ohne Feld (z. B. in einem schon offenen Fenster)
export function PersonPicker({ value, onChange, inline = false }: { value: number[]; onChange: (ids: number[]) => void; inline?: boolean }) {
  const { people } = useApp();
  const [search, setSearch] = useState('');
  if (!people.some((p) => !p.archived || value.includes(p.id))) return <Empty>Noch keine Personen angelegt. Das geht unter Verwaltung, Personen.</Empty>;
  if (inline) return <PersonList value={value} onChange={onChange} />;
  return (
    <Popover align="left" wide block trigger={({ toggle, open }) => (
      <button type="button" className={`pp-field ${open ? 'on' : ''}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => { setSearch(''); toggle(); }}>
        <span className="pp-chips">
          {value.length === 0 && <span className="pp-ph"><Icon n="user" size={18} />Person wählen</span>}
          {value.map((id) => {
            const p = people.find((x) => x.id === id); if (!p) return null;
            const c = personColor(people, id);
            return <span key={id} className="chip" style={{ background: c[0], color: c[1] }}>{p.name}</span>;
          })}
        </span>
        <Icon n="chevD" size={18} style={{ flex: 'none', color: '#5A616B', transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>
    )}>
      {({ close }) => (
        <div className="col" style={{ gap: 8 }}>
          <label className="searchbox" style={{ minHeight: 44, flex: 'none' }}><Icon n="search" size={18} style={{ color: '#5A616B' }} /><input aria-label="Person suchen" placeholder="Name suchen" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" /></label>
          <PersonList value={value} onChange={onChange} search={search} />
          <div className="row" style={{ justifyContent: 'space-between', gap: 8, paddingTop: 4 }}>
            <button type="button" className="link" disabled={!value.length} onClick={() => onChange([])}>Niemanden</button>
            <button type="button" className="ib go txt" style={{ minHeight: 44, padding: '0 22px' }} onClick={close}>Fertig{value.length ? ` · ${value.length}` : ''}</button>
          </div>
        </div>
      )}
    </Popover>
  );
}

// Große Suche oben auf der Seite: filtert die Liste darunter sofort beim Tippen
export function ListSearch({ value, onChange, placeholder, right = null }: { value: string; onChange: (v: string) => void; placeholder: string; right?: ReactNode }) {
  return (
    <label className="searchbox big">
      <Icon n="search" size={22} style={{ color: '#5A616B', flex: 'none' }} />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" enterKeyHint="search" />
      {value && <button type="button" className="searchclear" aria-label="Suche leeren" onClick={() => onChange('')}><Icon n="x" size={18} /></button>}
      {right}
    </label>
  );
}
