import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { SnoozeButton, PRESETS, Popover } from '../dates.jsx';
import { fmtShort } from '../util.js';

const ICONS = ['briefcase', 'list', 'book', 'key', 'shield', 'wallet', 'folder', 'mail', 'people', 'tag', 'lock', 'calendar', 'megaphone', 'file', 'image', 'link'];
import { PALETTE, WARN, GREY, TEAL, remaining, fmt } from '../util.js';


export const periodText = (p) => (p.start_date && p.end_date ? `${fmt(p.start_date)} bis ${fmt(p.end_date)}` : p.start_date ? `ab ${fmt(p.start_date)}` : `bis ${fmt(p.end_date)}`);

// Symbol des Projekts: Antippen öffnet die Auswahl (gilt für Filter, Karten und die Projektseite)
export function ProjectIconButton({ p, tone, onChange, size = 44 }) {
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

function ProjectCard({ p, index, stats, extra, onChange, onArchive, onDelete, onTasks, onOpen }) {
  const [ask, setAsk] = useState(false);
  const tone = PALETTE[index % 5];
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

export default function Projects() {
  const { projects, cards, reload, setView, setTaskFilter, toast } = useApp();
  const [name, setName] = useState('');
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [showArch, setShowArch] = useState(false);
  const [err, setErr] = useState('');

  const run = async (fn) => { setErr(''); try { await fn(); await reload(); return true; } catch (e) { setErr(e.message); return false; } };
  const stats = (p) => ({
    open: cards.filter((c) => c.kind === 'task' && !c.archived && c.project_id === p.id).length,
    done: cards.filter((c) => c.kind === 'task' && c.archived && c.project_id === p.id).length,
  });
  const active = projects.filter((p) => !p.archived);
  const arch = projects.filter((p) => p.archived);

  const create = async (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const ok = await run(async () => { await api.post('/api/projects', { name: n, start_date: start, end_date: end }); });
    if (ok) { setName(''); setStart(null); setEnd(null); toast({ text: `Projekt „${n}“ angelegt` }); }
  };
  const archive = async (p) => {
    await run(() => api.patch(`/api/projects/${p.id}`, { archived: !p.archived }));
    toast({
      text: p.archived ? `„${p.name}“ wiederhergestellt` : `„${p.name}“ archiviert`, action: 'Rückgängig',
      onAction: async () => { await api.patch(`/api/projects/${p.id}`, { archived: p.archived }); await reload(); },
    });
  };
  const remove = async (p) => {
    const ok = await run(() => api.del(`/api/projects/${p.id}`));
    if (ok) toast({ text: `„${p.name}“ gelöscht` });
  };
  const card = (p, i) => (
    <ProjectCard key={p.id} p={p} index={i} stats={stats(p)} extra={{ notes: cards.filter((c) => c.kind === 'info' && c.project_id === p.id).length, events: cards.filter((c) => c.kind === 'event' && c.project_id === p.id).length }}
      onOpen={() => setView('projekt', p.id)}
      onChange={(part) => run(() => api.patch(`/api/projects/${p.id}`, part))}
      onArchive={() => archive(p)} onDelete={() => remove(p)}
      onTasks={() => { setTaskFilter({ project: p.id }); setView('aufgaben'); }} />
  );

  return (
    <>
      <form className="addbar addbar-wrap" onSubmit={create}>
        <Icon n="briefcase" size={22} style={{ color: '#0B5258' }} />
        <input aria-label="Neues Projekt" placeholder="Neues Projekt, zum Beispiel Dienstkomitee, dann Enter" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        {(start || end) && <Chip c={TEAL}><Icon n="calendar" size={14} />{periodText({ start_date: start, end_date: end })}</Chip>}
        <SnoozeButton text="Beginn" value={start} presets={PRESETS.start} label="Beginn (optional)" icon="flag" removeLabel="Beginn entfernen" onPick={(d) => { setStart(d); if (d && end && end < d) setEnd(null); }} />
        <SnoozeButton text="Ende" value={end} presets={PRESETS.end} label="Ende (optional)" icon="calendar" removeLabel="Ende entfernen" onPick={(d) => setEnd(start && d && d < start ? start : d)} />
        <button className="ib go txt" type="submit" style={{ minHeight: 48, padding: '0 20px' }} disabled={!name.trim()}><Icon n="check" size={20} />Anlegen</button>
      </form>
      <p className="muted small" style={{ marginTop: -10, lineHeight: 1.5 }}>Beginn und Ende sind freiwillig und stehen im Kalender. Ohne Ende läuft ein Projekt dauerhaft, mit Ende siehst du die Restzeit in Monaten und Tagen. Beides kannst du jederzeit ändern.</p>
      {err && <div className="err" role="alert">{err}</div>}

      {projects.length === 0 && (
        <section className="card col" style={{ padding: '44px 24px', alignItems: 'center', textAlign: 'center', gap: 12 }}>
          <span style={{ width: 84, height: 84, borderRadius: 24, background: '#E1F0F1', color: '#0B5258', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="briefcase" size={42} /></span>
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>Noch keine Projekte</h2>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.55, maxWidth: 460 }}>Projekte bündeln Aufgaben, zum Beispiel „Dienstkomitee“ oder „Essen für den Kreisaufseher“. Aufgaben gehen auch ganz ohne Projekt.</p>
        </section>
      )}

      {active.length > 0 && <div className="agrid">{active.map((p, i) => card(p, i))}</div>}

      {arch.length > 0 && (
        <section className="col" style={{ gap: 12 }}>
          <button type="button" className="link" style={{ alignSelf: 'flex-start' }} aria-expanded={showArch} onClick={() => setShowArch(!showArch)}>
            {showArch ? 'Archivierte Projekte ausblenden' : `Archivierte Projekte anzeigen · ${arch.length}`}
          </button>
          {showArch && <div className="agrid">{arch.map((p, i) => card(p, active.length + i))}</div>}
        </section>
      )}
      {projects.length > 0 && active.length === 0 && <Empty>Alle Projekte sind archiviert.</Empty>}
    </>
  );
}
