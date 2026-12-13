import type { Project } from '../../../../shared/types.ts';
import { useState } from 'react';
import { Chip } from '../../ctx.tsx';
import { Icon, IconButton } from '../../icons.tsx';
import { SnoozeButton, PRESETS } from '../../dates.tsx';
import { fmtShort, PALETTE, WARN, GREY, TEAL, remaining } from '../../util.ts';

import { ProjectIconButton, periodText } from './parts.tsx';

export default function ProjectCard({ p, index, stats, extra, onChange, onArchive, onDelete, onTasks, onOpen }: {
  p: Project; index: number; stats: { open: number; done: number }; extra: { notes: number; events: number };
  onChange: (part: Record<string, unknown>) => void; onArchive: () => void; onDelete: () => void; onTasks: () => void; onOpen: () => void;
}) {
  const [ask, setAsk] = useState(false);
  const tone = PALETTE[index % 5] ?? GREY;
  const r = remaining(p.end_date);
  const total = stats.open + stats.done;
  const pct = total ? Math.round((stats.done / total) * 100) : 0;

  return (
    <article className="gcard" style={{ padding: '16px 16px 12px', gap: 12, overflow: 'visible', opacity: p.archived ? 0.8 : 1, background: p.archived ? '#FAF9F6' : '#fff' }}>
      <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
        <ProjectIconButton p={p} tone={tone} onChange={onChange} />
        <input className="ghost" aria-label={`Name von ${p.name}`} defaultValue={p.name} key={p.name} maxLength={80}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = p.name; e.currentTarget.blur(); } }}
          onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.name) onChange({ name: v }); else e.target.value = p.name; }} />
      </div>

      <div className="row" style={{ gap: 8 }}>
        {r ? <Chip c={r.warn ? WARN : TEAL}><Icon n="calendar" size={14} />{r.text}</Chip> : <Chip c={GREY}><Icon n="repeat" size={14} />Läuft dauerhaft</Chip>}
        {(p.start_date || p.end_date) && <span className="muted small">{periodText(p)}</span>}
        {p.archived && <Chip c={GREY}><Icon n="archive" size={14} />Archiviert</Chip>}
      </div>

      <div className="col" style={{ gap: 6 }}>
        <div style={{ height: 8, borderRadius: 999, background: '#ECEBE6', overflow: 'hidden' }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Anteil erledigt">
          <div style={{ width: `${pct}%`, height: '100%', background: '#0E6B73', borderRadius: 999, transition: 'width .3s' }} />
        </div>
        <div className="muted small">{total === 0 ? 'Noch keine Aufgaben' : `${stats.open} offen · ${stats.done} erledigt`}{extra.notes > 0 && ` · ${extra.notes} ${extra.notes === 1 ? 'Notiz' : 'Notizen'}`}{extra.events > 0 && ` · ${extra.events} ${extra.events === 1 ? 'Termin' : 'Termine'}`}</div>
      </div>

      <div className="pcard-dates">
        <SnoozeButton text={p.start_date ? `Beginn ${fmtShort(p.start_date)}` : 'Beginn setzen'} align="left" value={p.start_date} presets={PRESETS.start} label="Beginn" icon="flag" removeLabel="Beginn entfernen" onPick={(d) => onChange({ start_date: d })} />
        <SnoozeButton text={p.end_date ? `Ende ${fmtShort(p.end_date)}` : 'Ende setzen'} align="left" value={p.end_date} presets={PRESETS.end} label="Ende" icon="calendar" removeLabel="Ende entfernen" onPick={(d) => onChange({ end_date: d })} />
      </div>
      <button type="button" className="ib go txt pcard-open" onClick={onOpen}>Projekt öffnen<Icon n="arrowRight" size={18} /></button>
      <div className="pcard-acts">
        <IconButton icon="tasks" label={`Aufgaben anzeigen (${stats.open})`} onClick={onTasks} />
        <IconButton icon={p.archived ? 'undo' : 'archive'} label={p.archived ? 'Wiederherstellen' : 'Archivieren'} onClick={onArchive} />
        <IconButton icon="trash" label="Projekt löschen" tone="danger" pressed={ask} onClick={() => setAsk(!ask)} />
      </div>

      {ask && (
        <div className="warnbox">
          <p style={{ marginBottom: 10 }}>„{p.name}“ endgültig löschen? {total > 0 ? `Die ${total} ${total === 1 ? 'Aufgabe bleibt' : 'Aufgaben bleiben'} erhalten und ${total === 1 ? 'steht' : 'stehen'} danach ohne Projekt.` : 'Keine Aufgabe ist betroffen.'} Archivieren ist meistens besser.</p>
          <div className="row" style={{ gap: 8 }}><button className="btn" onClick={onDelete}>Ja, löschen</button><button className="btn" onClick={() => setAsk(false)}>Abbrechen</button></div>
        </div>
      )}
    </article>
  );
}

