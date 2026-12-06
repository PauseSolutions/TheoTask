import { notePlain } from '../richtext.js';
import { useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { FileTile, isImage, useFileDrop } from '../files.jsx';
import { PALETTE, WARN, ago } from '../util.js';

const ICONS = ['list', 'book', 'key', 'shield', 'wallet', 'folder', 'mail', 'people', 'briefcase', 'tag', 'lock', 'calendar', 'megaphone', 'file', 'image', 'link'];
const NONE = { id: null, name: 'Ohne Rubrik', icon: 'folder', tone: 5 };

function InfoCard({ c, rubric }) {
  const { openCard, reload, toast } = useApp();
  const [drop, setDrop] = useState(false);
  const r = rubric || NONE;
  const tone = PALETTE[r.tone] || PALETTE[5];
  const files = c.files || [];
  const cover = files.find(isImage);

  const attach = async (list) => {
    const arr = Array.from(list || []);
    if (!arr.length) return;
    try {
      await api.upload(`/api/cards/${c.id}/attachments`, arr);
      await reload();
      toast({ text: arr.length === 1 ? `„${arr[0].name}“ angehängt` : `${arr.length} Dateien angehängt` });
    } catch (e) { toast({ text: e.message }); }
  };

  return (
    <article className={`gcard ${drop ? 'drop' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDrop(true); }} onDragLeave={() => setDrop(false)}
      onDrop={(e) => { e.preventDefault(); setDrop(false); attach(e.dataTransfer.files); }}>
      <div className="cover" style={{ background: tone[0], color: tone[1] }}>
        {cover ? <img src={`/api/attachments/${cover.id}?inline=1`} alt="" loading="lazy" /> : <Icon n={r.icon} size={54} style={{ opacity: 0.55 }} />}
        {c.confidential && <span className="chip over" style={{ position: 'absolute', top: 10, right: 10, background: WARN[0], color: WARN[1] }}><Icon n="lock" size={14} />Vertraulich</span>}
      </div>
      <div className="col" style={{ padding: '14px 16px 12px', gap: 8, flex: 1 }}>
        <div className="row" style={{ gap: 6, color: tone[1], fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}><Icon n={r.icon} size={14} />{r.name}</div>
        <button className="t stretch clamp2" style={{ fontSize: 17, fontWeight: 700 }} onClick={() => openCard(c.id)}>{c.title}</button>
        {c.note && <p className="muted clamp2" style={{ fontSize: 14, lineHeight: 1.5 }}>{notePlain(c.note)}</p>}
        {files.length > 0 && (
          <div className="row" style={{ gap: 8, marginTop: 2 }}>
            {files.slice(0, 3).map((f) => <FileTile key={f.id} name={f.filename} mime={f.mime} size={38} />)}
            {files.length > 3 && <span className="muted small" style={{ fontWeight: 700 }}>+{files.length - 3}</span>}
          </div>
        )}
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 'auto', paddingTop: 6, flexWrap: 'nowrap' }}>
          <span className="muted small">{files.length ? `${files.length} ${files.length === 1 ? 'Datei' : 'Dateien'}` : 'Keine Dateien'} · {ago(c.updated_at)}</span>
          <label className="ib" title="Datei anhängen" aria-label="Datei anhängen" style={{ position: 'relative', zIndex: 2 }}>
            <Icon n="upload" size={18} />
            <input type="file" multiple onChange={(e) => { attach(e.target.files); e.target.value = ''; }} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
          </label>
        </div>
      </div>
    </article>
  );
}

function InfoRow({ c, rubric }) {
  const { openCard, reload, toast } = useApp();
  const r = rubric || NONE;
  const tone = PALETTE[r.tone] || PALETTE[5];
  const files = c.files || [];
  const attach = async (list) => {
    const arr = Array.from(list || []);
    if (!arr.length) return;
    try { await api.upload(`/api/cards/${c.id}/attachments`, arr); await reload(); toast({ text: arr.length === 1 ? `„${arr[0].name}“ angehängt` : `${arr.length} Dateien angehängt` }); } catch (e) { toast({ text: e.message }); }
  };
  const [dropProps, dropping] = useFileDrop(attach);
  return (
    <div className={`irow ${dropping ? 'drop' : ''}`} {...dropProps}>
      <span className="irow-ico" style={{ background: tone[0], color: tone[1] }}><Icon n={r.icon} size={22} /></span>
      <button className="t irow-main" onClick={() => openCard(c.id)}>
        <span className="irow-title">{c.title}{c.confidential && <Icon n="lock" size={14} style={{ display: 'inline-block', marginLeft: 6, color: WARN[1] }} />}</span>
        <span className="muted small irow-sub">{r.name}{c.note ? ` · ${notePlain(c.note)}` : ''}</span>
      </button>
      <span className="muted small irow-meta">{files.length ? `${files.length} ${files.length === 1 ? 'Datei' : 'Dateien'}` : '–'} · {ago(c.updated_at)}</span>
      <label className="ib" title="Datei anhängen" aria-label="Datei anhängen" style={{ position: 'relative' }}>
        <Icon n="upload" size={18} />
        <input type="file" multiple onChange={(e) => { attach(e.target.files); e.target.value = ''; }} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
      </label>
    </div>
  );
}
export default function Infos() {
  const { cards, rubrics, openNew, setView } = useApp();
  const [sel, setSel] = useState('all');
  const [q, setQ] = useState('');
  const [mode, setModeS] = useState(() => localStorage.getItem('infosView') === 'list' ? 'list' : 'grid');
  const setMode = (m) => { setModeS(m); try { localStorage.setItem('infosView', m); } catch { /* egal */ } };
  const infos = cards.filter((c) => c.kind === 'info');
  const noneCount = infos.filter((c) => !c.rubric_id).length;
  const rOf = (c) => rubrics.find((r) => r.id === c.rubric_id);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const order = (c) => { const i = rubrics.findIndex((r) => r.id === c.rubric_id); return i < 0 ? 999 : i; };
    return infos
      .filter((c) => (sel === 'all' || (sel === 'none' ? !c.rubric_id : c.rubric_id === sel)) && (!t || `${c.title} ${notePlain(c.note)} ${(c.files || []).map((f) => f.filename).join(' ')}`.toLowerCase().includes(t)))
      .sort((a, b) => order(a) - order(b) || a.title.localeCompare(b.title, 'de'));
  }, [infos, rubrics, sel, q]);

  if (infos.length === 0 && rubrics.length === 0) {
    return (
      <section className="card col" style={{ padding: '48px 24px', alignItems: 'center', textAlign: 'center', gap: 14 }}>
        <span style={{ width: 84, height: 84, borderRadius: 24, background: '#E1F0F1', color: '#0B5258', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="folder" size={42} /></span>
        <h2 style={{ fontSize: 20, fontWeight: 700 }}>Hier sammelst du, was du oft brauchst</h2>
        <p className="muted" style={{ fontSize: 15, lineHeight: 1.55, maxWidth: 460 }}>Gruppenlisten, Anweisungen, Zugänge, Kontoprüfungen. Lege eine Info an und ziehe Dateien einfach darauf. Rubriken denkst du dir selbst aus.</p>
        <div className="row" style={{ gap: 10, justifyContent: 'center' }}>
          <button className="ib go txt" style={{ minHeight: 48, padding: '0 22px' }} onClick={() => openNew('info')}><Icon n="plus" size={20} />Erste Info anlegen</button>
          <button className="ib txt" style={{ minHeight: 48, padding: '0 18px' }} onClick={() => setView('vorlage')}><Icon n="gear" size={18} />Rubriken anlegen (Einstellungen)</button>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className="row" style={{ gap: 12 }}>
        <label className="searchbox big" style={{ flex: '1 1 220px', width: 'auto' }}><Icon n="search" size={22} style={{ color: '#5A616B' }} /><input aria-label="Infos durchsuchen" placeholder="Infos und Dateien durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /></label>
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
        <IconButton icon="gear" label="Rubriken in den Einstellungen pflegen" onClick={() => setView('vorlage')} />
      </div>
      {infos.length > 0 && list.length === 0 && <Empty>Nichts gefunden.</Empty>}
      {mode === 'grid'
        ? <div className="igrid">{list.map((c) => <InfoCard key={c.id} c={c} rubric={rOf(c)} />)}</div>
        : <section className="card" style={{ padding: '4px 16px' }}>{list.map((c) => <InfoRow key={c.id} c={c} rubric={rOf(c)} />)}</section>}
    </>
  );
}
