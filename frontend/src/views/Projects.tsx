import { useState, type FormEvent } from 'react';
import type { Project } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { useApp, Chip, Empty } from '../ctx.tsx';
import { Icon } from '../icons.tsx';
import { SnoozeButton, PRESETS } from '../dates.tsx';
import ProjectCard from './projects/ProjectCard.tsx';
import { periodText } from './projects/parts.tsx';
import { TEAL, errMsg } from '../util.ts';

export default function Projects() {
  const { projects, cards, reload, setView, setTaskFilter, toast } = useApp();
  const [name, setName] = useState('');
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [showArch, setShowArch] = useState(false);
  const [err, setErr] = useState('');

  const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); await reload(); return true; } catch (e) { setErr(errMsg(e)); return false; } };
  const stats = (p: Project) => ({
    open: cards.filter((c) => c.kind === 'task' && !c.archived && c.project_id === p.id).length,
    done: cards.filter((c) => c.kind === 'task' && c.archived && c.project_id === p.id).length,
  });
  const active = projects.filter((p) => !p.archived);
  const arch = projects.filter((p) => p.archived);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const ok = await run(async () => { await api.post('/api/projects', { name: n, start_date: start, end_date: end }); });
    if (ok) { setName(''); setStart(null); setEnd(null); toast({ text: `Projekt „${n}“ angelegt` }); }
  };
  const archive = async (p: Project) => {
    await run(() => api.patch(`/api/projects/${p.id}`, { archived: !p.archived }));
    toast({
      text: p.archived ? `„${p.name}“ wiederhergestellt` : `„${p.name}“ archiviert`, action: 'Rückgängig',
      onAction: async () => { await api.patch(`/api/projects/${p.id}`, { archived: p.archived }); await reload(); },
    });
  };
  const remove = async (p: Project) => {
    const ok = await run(() => api.del(`/api/projects/${p.id}`));
    if (ok) toast({ text: `„${p.name}“ gelöscht` });
  };
  const card = (p: Project, i: number) => (
    <ProjectCard key={p.id} p={p} index={i} stats={stats(p)} extra={{ notes: cards.filter((c) => c.kind === 'info' && c.project_id === p.id).length, events: cards.filter((c) => c.kind === 'event' && c.project_id === p.id).length }}
      onOpen={() => setView('projekt', p.id)}
      onChange={(part: Record<string, unknown>) => run(() => api.patch(`/api/projects/${p.id}`, part))}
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

