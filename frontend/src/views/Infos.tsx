import { notePlain } from '../richtext.ts';
import { useMemo, useState } from 'react';
import type { Card } from '../../../shared/types.ts';
import { useApp, Empty } from '../ctx.tsx';
import { Icon, IconButton } from '../icons.tsx';
import { InfoCard, InfoRow } from './infos/InfoCards.tsx';
import RubricManager from './infos/RubricManager.tsx';

export default function Infos() {
  const { cards, rubrics, projects, openNew } = useApp();
  const [sel, setSel] = useState<'all' | 'none' | number>('all');
  const [q, setQ] = useState('');
  const [manage, setManage] = useState(false);
  const [mode, setModeS] = useState<'grid' | 'list'>(() => localStorage.getItem('infosView') === 'list' ? 'list' : 'grid');
  const setMode = (m: 'grid' | 'list') => { setModeS(m); try { localStorage.setItem('infosView', m); } catch { /* egal */ } };
  const infos = cards.filter((c) => c.kind === 'info');
  const noneCount = infos.filter((c) => !c.rubric_id).length;
  const rOf = (c: Card) => rubrics.find((r) => r.id === c.rubric_id);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const order = (c: Card) => { const i = rubrics.findIndex((r) => r.id === c.rubric_id); return i < 0 ? 999 : i; };
    return infos
      .filter((c) => (sel === 'all' || (sel === 'none' ? !c.rubric_id : c.rubric_id === sel)) && (!t || `${c.title} ${notePlain(c.note)} ${(c.files || []).map((f) => f.filename).join(' ')} ${projects.find((x) => x.id === c.project_id)?.name || ''}`.toLowerCase().includes(t)))
      .sort((a, b) => order(a) - order(b) || a.title.localeCompare(b.title, 'de'));
  }, [infos, rubrics, projects, sel, q]);

  if (infos.length === 0 && rubrics.length === 0 && !manage) {
    return (
      <section className="card col" style={{ padding: '48px 24px', alignItems: 'center', textAlign: 'center', gap: 14 }}>
        <span style={{ width: 84, height: 84, borderRadius: 24, background: '#E1F0F1', color: '#0B5258', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="folder" size={42} /></span>
        <h2 style={{ fontSize: 20, fontWeight: 700 }}>Hier sammelst du, was du oft brauchst</h2>
        <p className="muted" style={{ fontSize: 15, lineHeight: 1.55, maxWidth: 460 }}>Gruppenlisten, Anweisungen, Zugänge, Kontoprüfungen. Lege eine Info an und ziehe Dateien einfach darauf. Rubriken denkst du dir selbst aus.</p>
        <div className="row" style={{ gap: 10, justifyContent: 'center' }}>
          <button className="ib go txt" style={{ minHeight: 48, padding: '0 22px' }} onClick={() => openNew('info')}><Icon n="plus" size={20} />Erste Info anlegen</button>
          <button className="ib txt" style={{ minHeight: 48, padding: '0 18px' }} onClick={() => setManage(true)}><Icon n="gear" size={18} />Rubriken anlegen</button>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="row" style={{ gap: 12 }}>
        <label className="searchbox big" style={{ flex: '1 1 220px', width: 'auto' }}><Icon n="search" size={22} style={{ color: '#5A616B' }} /><input aria-label="Infos durchsuchen" placeholder="Infos durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <div className="seg" role="group" aria-label="Ansicht">
          <button type="button" className={mode === 'grid' ? 'on' : ''} aria-pressed={mode === 'grid'} aria-label="Kacheln" title="Kacheln" onClick={() => setMode('grid')}><Icon n="tasks" size={18} /></button>
          <button type="button" className={mode === 'list' ? 'on' : ''} aria-pressed={mode === 'list'} aria-label="Liste" title="Liste" onClick={() => setMode('list')}><Icon n="list" size={18} /></button>
        </div>
        <button className="ib go txt" style={{ minHeight: 44, padding: '0 18px' }} onClick={() => openNew('info')}><Icon n="plus" size={20} />Neue Info</button>
      </div>
      <div className="row" style={{ gap: 8 }} role="tablist" aria-label="Rubrik">
        <button type="button" role="tab" aria-selected={sel === 'all'} className={`tab ${sel === 'all' ? 'tabon' : ''}`} onClick={() => setSel('all')}>Alle · {infos.length}</button>
        {rubrics.map((r) => (
          <button key={r.id} type="button" role="tab" aria-selected={sel === r.id} className={`tab ${sel === r.id ? 'tabon' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }} onClick={() => setSel(sel === r.id ? 'all' : r.id)}>
            <Icon n={r.icon} size={16} />{r.name} · {infos.filter((c) => c.rubric_id === r.id).length}
          </button>
        ))}
        {noneCount > 0 && rubrics.length > 0 && <button type="button" role="tab" aria-selected={sel === 'none'} className={`tab ${sel === 'none' ? 'tabon' : ''}`} onClick={() => setSel(sel === 'none' ? 'all' : 'none')}>Ohne Rubrik · {noneCount}</button>}
        <IconButton icon="gear" label={manage ? 'Rubriken schließen' : 'Rubriken verwalten'} pressed={manage} onClick={() => setManage(!manage)} />
      </div>
      {manage && <RubricManager rubrics={rubrics} infos={infos} onClose={() => setManage(false)} />}
      {infos.length > 0 && list.length === 0 && <Empty>Nichts gefunden.</Empty>}
      {mode === 'grid'
        ? <div className="igrid">{list.map((c) => <InfoCard key={c.id} c={c} rubric={rOf(c)} />)}</div>
        : <section className="card" style={{ padding: '4px 16px' }}>{list.map((c) => <InfoRow key={c.id} c={c} rubric={rOf(c)} />)}</section>}
    </>
  );
}

