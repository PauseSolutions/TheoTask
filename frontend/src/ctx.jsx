import { createContext, useContext } from 'react';
import { Icon } from './icons.jsx';
import { PALETTE, GREY, fileLabel } from './util.js';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

// Name der Versammlung, das letzte Wort in Akzentfarbe (z. B. Musterstadt-Nord)
export function BrandName({ name, size = 20 }) {
  const m = String(name || '').match(/^(.*[-\s])([^-\s]+)$/);
  return (
    <span style={{ fontSize: size, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.1 }}>
      {m ? <>{m[1]}<span style={{ color: '#0E6B73' }}>{m[2]}</span></> : <span style={{ color: '#0E6B73' }}>{name}</span>}
    </span>
  );
}

export function Logo({ size = 40 }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true" style={{ flex: 'none', display: 'block' }}>
      <rect width="120" height="120" rx="30" fill="#0E6B73" />
      <circle cx="68" cy="47" r="10" fill="#F5B544" />
      <path d="M44 98V52C44 32 55 22 69 22C85 22 95 33 95 46C95 57 89 64 81 66" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M30 98H58" stroke="rgba(255,255,255,.5)" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export const Chip = ({ c = GREY, children, style }) => (
  <span className="chip" style={{ background: c[0], color: c[1], ...style }}>{children}</span>
);

export const Tabs = ({ items }) => (
  <>
    {items.map((t) => (
      <button key={t.key ?? t.label} type="button" className={`tab ${t.on ? 'tabon' : ''}`} onClick={t.onClick}>
        {t.label}{t.count !== undefined ? ` · ${t.count}` : ''}
      </button>
    ))}
  </>
);

export function personColor(people, id) {
  const i = people.findIndex((p) => p.id === id);
  if (i < 0 || people[i].archived) return GREY;
  return PALETTE[i % PALETTE.length];
}

export function Who({ ids }) {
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

export const FilesChip = ({ n }) =>
  n > 0 ? <span className="chip" style={{ background: '#fff', color: '#3D434B', border: '1px solid #CFCCC1' }}>{fileLabel(n)}</span> : null;

export const Empty = ({ children }) => <p className="muted" style={{ fontSize: 15, lineHeight: 1.5 }}>{children}</p>;

export const SectionTitle = ({ children }) => (
  <h2 style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#5A616B' }}>{children}</h2>
);

// Mehrfachauswahl von Personen (aktive, plus bereits zugewiesene archivierte)
export function PersonPicker({ value, onChange }) {
  const { people } = useApp();
  const list = people.filter((p) => !p.archived || value.includes(p.id));
  if (!list.length) return <Empty>Noch keine Personen angelegt. Das geht unter Verwaltung, Personen.</Empty>;
  return (
    <div className="row" style={{ gap: 6 }}>
      {list.map((p) => {
        const on = value.includes(p.id);
        return (
          <button key={p.id} type="button" className={`tab ${on ? 'tabon' : ''}`} onClick={() => onChange(on ? value.filter((i) => i !== p.id) : [...value, p.id])}>
            {p.name}
          </button>
        );
      })}
    </div>
  );
}

// Große Suche oben auf der Seite: filtert die Liste darunter sofort beim Tippen
export function ListSearch({ value, onChange, placeholder }) {
  return (
    <label className="searchbox big">
      <Icon n="search" size={22} style={{ color: '#5A616B', flex: 'none' }} />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" enterKeyHint="search" />
      {value && <button type="button" className="searchclear" aria-label="Suche leeren" onClick={() => onChange('')}><Icon n="x" size={18} /></button>}
    </label>
  );
}
