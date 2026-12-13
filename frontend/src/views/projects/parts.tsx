import type { Project } from '../../../../shared/types.ts';
import { Icon } from '../../icons.tsx';
import { Popover } from '../../dates.tsx';
import { fmt, type Tone } from '../../util.ts';

const ICONS = ['briefcase', 'list', 'book', 'key', 'shield', 'wallet', 'folder', 'mail', 'people', 'tag', 'lock', 'calendar', 'megaphone', 'file', 'image', 'link'];

export const periodText = (p: Pick<Project, 'start_date' | 'end_date'>): string => (p.start_date && p.end_date ? `${fmt(p.start_date)} bis ${fmt(p.end_date)}` : p.start_date ? `ab ${fmt(p.start_date)}` : `bis ${fmt(p.end_date)}`);

// Symbol des Projekts: Antippen öffnet die Auswahl (gilt für Filter, Karten und die Projektseite)
export function ProjectIconButton({ p, tone, onChange, size = 44 }: { p: Pick<Project, 'icon'>; tone: Tone; onChange: (part: { icon: string }) => void; size?: number }) {
  return (
        <Popover align="left" trigger={({ toggle, open }) => (
            <button type="button" className="ib" aria-label="Symbol des Projekts ändern" title="Symbol ändern" aria-expanded={open} onClick={toggle} style={{ flex: 'none', width: size, height: size, borderRadius: 12, background: tone[0], color: tone[1], border: 0 }}><Icon n={p.icon || 'briefcase'} size={22} /></button>
          )}>
            {({ close }) => (
              <div style={{ padding: 6, minWidth: 220 }}>
                <div className="lbl" style={{ margin: '2px 2px 8px' }}>Symbol</div>
                <div className="row" style={{ gap: 6 }}>
                  {ICONS.map((ic) => <button key={ic} type="button" className={`ib ${p.icon === ic ? 'on' : ''}`} aria-label={ic} aria-pressed={p.icon === ic} onClick={() => { onChange({ icon: ic }); close(); }}><Icon n={ic} size={20} /></button>)}
                </div>
              </div>
            )}
          </Popover>
  );
}

