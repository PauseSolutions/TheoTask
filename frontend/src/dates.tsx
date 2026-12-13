import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, IconButton } from './icons.tsx';
import { today, addDays, addMonths, daysUntilMonday, fmt, fmtShort, diff, rel, nextMeetings } from './util.ts';

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

// Schnellwahl: [Beschriftung, () => ISO-Datum]
export type Preset = [label: string, get: () => string];
export const PRESETS: Record<'follow' | 'ann' | 'start' | 'event' | 'mail' | 'end', Preset[]> = {
  follow: [['Morgen', () => addDays(today(), 1)], ['In 3 Tagen', () => addDays(today(), 3)], ['Nächste Woche', () => addDays(today(), daysUntilMonday())], ['In 2 Wochen', () => addDays(today(), 14)], ['In 1 Monat', () => addMonths(today(), 1)]],
  ann: [['Heute', () => today()], ['Morgen', () => addDays(today(), 1)], ['Nächste Woche', () => addDays(today(), daysUntilMonday())], ['In 2 Wochen', () => addDays(today(), 14)], ['In 4 Wochen', () => addDays(today(), 28)]],
  start: [['Heute', () => today()], ['Morgen', () => addDays(today(), 1)], ['Nächste Woche', () => addDays(today(), daysUntilMonday())], ['In 2 Wochen', () => addDays(today(), 14)], ['In 1 Monat', () => addMonths(today(), 1)]],
  event: [['Heute', () => today()], ['Morgen', () => addDays(today(), 1)], ['Nächste Woche', () => addDays(today(), daysUntilMonday())], ['In 2 Wochen', () => addDays(today(), 14)], ['In 1 Monat', () => addMonths(today(), 1)]],
  mail: [['Heute', () => today()], ['Morgen', () => addDays(today(), 1)], ['In 3 Tagen', () => addDays(today(), 3)], ['In 1 Woche', () => addDays(today(), 7)]],
  end: [['In 1 Monat', () => addMonths(today(), 1)], ['In 3 Monaten', () => addMonths(today(), 3)], ['In 6 Monaten', () => addMonths(today(), 6)], ['In 1 Jahr', () => addMonths(today(), 12)]],
};

// Schnellwahl für Bekanntmachungen: die nächsten Zusammenkünfte
export const annPresets = (day: number): Preset[] => nextMeetings(day, 4).map((iso, i) => [i === 0 ? (iso === today() ? 'Heute (Zusammenkunft)' : 'Nächste Zusammenkunft') : i === 1 ? 'Übernächste' : `In ${i} Wochen`, () => iso]);

// Monatskalender, Woche beginnt am Montag; mark = Wochentag (0 = So), der hervorgehoben wird
export function Calendar({ value, onPick, mark }: { value?: string | null; onPick: (iso: string) => void; mark?: number }) {
  const [ym, setYm] = useState((value || today()).slice(0, 7));
  const [y = 0, m = 1] = ym.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1, 12).getDay() + 6) % 7;
  const days = new Date(y, m, 0).getDate();
  const t = today();
  const shift = (n: number) => { const d = new Date(y, m - 1 + n, 1, 12); setYm(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  // Immer sechs Wochenzeilen: so bleibt der Kalender in jedem Monat gleich hoch und die Knöpfe wandern beim Blättern nicht
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length < 42) cells.push(null);
  return (
    <div className="cal" role="group" aria-label="Kalender">
      <div className="cal-head">
        <IconButton icon="chevL" label="Vorheriger Monat" onClick={() => shift(-1)} />
        <div className="cal-title">{MONTHS[m - 1]} {y}</div>
        <IconButton icon="chevR" label="Nächster Monat" onClick={() => shift(1)} />
      </div>
      <div className="cal-grid">
        {WD.map((d) => <div key={d} className="cal-wd">{d}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} className="cal-day" aria-hidden="true" style={{ visibility: 'hidden' }} />;
          const iso = `${ym}-${String(d).padStart(2, '0')}`;
          const cls = ['cal-day', iso === value ? 'sel' : '', iso === t ? 'today' : '', iso < t ? 'past' : '', (i % 7) > 4 ? 'we' : '', mark !== undefined && new Date(`${iso}T12:00:00`).getDay() === mark ? 'mark' : ''].join(' ');
          return <button key={iso} type="button" className={cls} aria-label={fmt(iso)} aria-pressed={iso === value} onClick={() => onPick(iso)}>{d}</button>;
        })}
      </div>
      <div className="cal-foot">
        <button type="button" className="link" onClick={() => { setYm(t.slice(0, 7)); onPick(t); }}>Heute</button>
      </div>
    </div>
  );
}

function QuickChips({ presets, value, onPick, onClear }: { presets: Preset[]; value: string | null | undefined; onPick: (iso: string) => void; onClear: (() => void) | null }) {
  return (
    <div className="qchips">
      {onClear && <button type="button" className="qchip" onClick={onClear} aria-label="Datum entfernen"><span className="q1" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon n="x" size={14} />Kein Datum</span><span className="q2">entfernen</span></button>}
      {presets.map(([label, get]) => {
        const iso = get();
        return (
          <button key={label} type="button" className={`qchip ${iso === value ? 'on' : ''}`} onClick={() => onPick(iso)}>
            <span className="q1">{label}</span><span className="q2">{fmtShort(iso)}</span>
          </button>
        );
      })}
    </div>
  );
}

// Datumsfeld: Schnellwahl mit einem Tipp, Tag für Tag verschieben, Kalender bei Bedarf.
export function DateField({ value, onChange, presets = PRESETS.follow, clearable = true, startOpen = false, mark }: {
  value: string | null | undefined; onChange: (iso: string | null) => void; presets?: Preset[]; clearable?: boolean; startOpen?: boolean; mark?: number;
}) {
  const [open, setOpen] = useState(startOpen);
  const pick = (v: string | null) => { onChange(v); setOpen(false); };
  return (
    <div className="datef">
      <div className="datef-bar">
        {value && <IconButton icon="chevL" label="Einen Tag früher" onClick={() => onChange(addDays(value, -1))} />}
        <button type="button" className={`datef-main ${value ? '' : 'empty'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon n="calendar" size={20} />
          {value ? (
            <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2, minWidth: 0 }}>
              <strong style={{ whiteSpace: 'nowrap' }}>{fmt(value)}</strong>
              <span className="muted small" style={{ whiteSpace: 'nowrap' }}>{rel(diff(value))}</span>
            </span>
          ) : <span>Datum wählen</span>}
          <Icon n="chevD" size={16} style={{ marginLeft: 'auto', transform: open ? 'rotate(180deg)' : 'none' }} />
        </button>
        {value && <IconButton icon="chevR" label="Einen Tag später" onClick={() => onChange(addDays(value, 1))} />}
      </div>
      <QuickChips presets={presets} value={value} onPick={pick} onClear={value && clearable ? () => pick(null) : null} />
      {open && <Calendar value={value} onPick={pick} mark={mark} />}
    </div>
  );
}

// Kleiner Aufklapp-Container, schließt bei Klick daneben oder Esc
export function Popover({ trigger, children, align = 'right', up = false, wide = false, block = false }: {
  trigger: (s: { open: boolean; toggle: () => void }) => ReactNode;
  children: (s: { close: () => void }) => ReactNode;
  align?: 'left' | 'right'; up?: boolean; wide?: boolean; block?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Lage: am Computer hängt das Fenster per CSS am Knopf (dx = seitlich zurückgeschoben, up = nach oben).
  // Auf dem Handy liegt es fest im Bild (fixed, damit nichts es verdeckt oder abschneidet), aber direkt am Knopf: darunter, bei Platzmangel darüber.
  type Place = { dx: number; up: boolean; fixed?: { left: number; width: number; top?: number; bottom?: number; maxH: number } };
  const [place, setPlace] = useState<Place>({ dx: 0, up: false });
  const ref = useRef<HTMLSpanElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const dxRef = useRef(0);
  useLayoutEffect(() => {
    if (!open || !popRef.current) { dxRef.current = 0; setPlace({ dx: 0, up: false }); return undefined; }
    const measure = () => {
      const el = popRef.current;
      if (!el) return;
      const trig = ref.current?.getBoundingClientRect();
      const vw = document.documentElement.clientWidth, vh = window.innerHeight;
      const M = 8;
      let next: Place;
      if (vw <= 900 && trig) {
        const bar = 84; // unten die Tableiste
        const width = Math.min(wide ? 380 : 320, vw - 2 * M);
        const left = Math.max(M, Math.min(align === 'left' ? trig.left : trig.right - width, vw - M - width));
        const h = el.scrollHeight + 2; // natürliche Höhe, auch wenn das Fenster gerade gekürzt ist
        const below = vh - bar - trig.bottom - 6, above = trig.top - 6 - M;
        const flip = !up && h > below && above > below;
        const room = Math.max(120, Math.floor(flip ? above : below));
        next = { dx: 0, up: flip, fixed: { left, width, maxH: room, ...(flip ? { bottom: vh - trig.top + 6 } : { top: trig.bottom + 6 }) } };
      } else {
        // Platz oben und unten vom Knopf aus rechnen, nicht von der aktuellen Lage: so stimmt es auch, wenn das Fenster wächst (Kalender aufklappen)
        const r = el.getBoundingClientRect();
        let dx = 0;
        const left = r.left - dxRef.current, right = r.right - dxRef.current;
        if (left < M) dx = M - left; else if (right > vw - M) dx = vw - M - right;
        const below = trig ? vh - trig.bottom - 6 : Infinity;
        const above = trig ? trig.top - 6 - M : 0;
        next = { dx, up: !up && !!trig && r.height > below && r.height <= above };
      }
      dxRef.current = next.dx;
      setPlace((o) => (JSON.stringify(o) === JSON.stringify(next) ? o : next));
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(popRef.current);
    // Baut die Seite hinter dem offenen Fenster noch einmal um (Knopf rutscht) oder scrollt sie, neu rechnen
    if (ro) { ro.observe(document.body); if (ref.current) ro.observe(ref.current); }
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [open, up, align, wide]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('touchstart', away);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('touchstart', away); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  return (
    <span className={`popwrap ${block ? 'block' : ''}`} ref={ref}>
      {trigger({ open, toggle: () => setOpen(!open) })}
      {open && <div ref={popRef} className={`pop ${align} ${wide ? 'wide' : ''} ${up || place.up ? 'up' : ''}`} style={place.fixed ? { position: 'fixed', left: place.fixed.left, width: place.fixed.width, top: place.fixed.top, bottom: place.fixed.bottom, maxHeight: place.fixed.maxH, overflowY: 'auto' } : place.dx ? { transform: `translateX(${place.dx}px)` } : undefined} role="dialog">{children({ close: () => setOpen(false) })}</div>}
    </span>
  );
}

// Wiedervorlage in zwei Tipps: Uhr-Symbol, dann Zeitpunkt
export function SnoozeButton({ text, align, value, onPick, mark, presets = PRESETS.follow, label = 'Wiedervorlage setzen', icon = 'clock', removeLabel = 'Wiedervorlage entfernen' }: {
  text?: string; align?: 'left' | 'right'; value?: string | null; onPick: (iso: string | null) => void; mark?: number; presets?: Preset[];
  label?: string; icon?: string; removeLabel?: string;
}) {
  const [cal, setCal] = useState(false);
  return (
    <Popover align={align} trigger={({ toggle, open }) => (text
      ? <button type="button" className={`ib txt ${open ? 'on' : ''}`} style={{ minHeight: 44 }} aria-label={label} aria-expanded={open} onClick={() => { setCal(false); toggle(); }}><Icon n={icon} size={18} />{text}</button>
      : <IconButton icon={icon} label={label} onClick={() => { setCal(false); toggle(); }} pressed={open} />)}>
      {({ close }) => (
        <div className="col" style={{ gap: 2 }}>
          <div className="lbl" style={{ margin: '4px 8px 6px' }}>{label}</div>
          {presets.map(([l, get]) => {
            const iso = get();
            return (
              <button key={l} type="button" className="prow" onClick={() => { onPick(iso); close(); }}>
                <span>{l}</span><span className="muted small">{fmtShort(iso)}</span>
              </button>
            );
          })}
          <button type="button" className="prow" onClick={() => setCal(!cal)}><span><Icon n="calendar" size={16} style={{ display: 'inline-block', verticalAlign: '-3px', marginRight: 8 }} />Datum wählen</span></button>
          {cal && <Calendar value={value} mark={mark} onPick={(v) => { onPick(v); close(); }} />}
          {value && <button type="button" className="prow" onClick={() => { onPick(null); close(); }}><span className="muted">{removeLabel}</span></button>}
        </div>
      )}
    </Popover>
  );
}
