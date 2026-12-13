import { Icon } from '../../icons.tsx';
import type { Tone } from '../../util.ts';

const DAY = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const dayInfo = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return { wd: DAY[d.getDay()] ?? '', dn: d.getDate(), mon: d.toLocaleDateString('de-DE', { month: 'short' }) }; };

export function Tile({ icon, tone, count, label, short, sub, on, hot, onClick }: { icon: string; tone: Tone; count: number; label: string; short?: string; sub: string; on: boolean; hot?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`tile ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      <span className="tile-ic" style={{ background: tone[0], color: tone[1] }}><Icon n={icon} size={22} /></span>
      <span className="tile-n" style={{ color: hot && count > 0 ? '#8A4200' : '#1C1F23' }}>{count}</span>
      <span className="tile-l"><span className="l-full">{label}</span><span className="l-short">{short || label}</span></span>
      <span className="tile-s">{sub}</span>
    </button>
  );
}


// Sonne im Bogen des Hirtenstabs, wie im Logo
export function Sun() {
  return (
    <svg viewBox="0 0 120 120" width="260" height="260" aria-hidden="true" style={{ position: 'absolute', right: -20, top: -34, opacity: 0.18, pointerEvents: 'none' }}>
      <circle cx="68" cy="47" r="11" fill="#F5B544" />
      <path d="M44 98V52C44 32 55 22 69 22C85 22 95 33 95 46C95 57 89 64 81 66" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

