import { notePlain } from '../richtext.js';
import { useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { FileTile, isImage, useFileDrop } from '../files.jsx';
import { PALETTE, WARN, ago } from '../util.js';

const ICONS = ['list', 'book', 'key', 'shield', 'wallet', 'folder', 'mail', 'people', 'briefcase', 'tag', 'lock', 'calendar', 'megaphone', 'file', 'image', 'link'];
const NONE = { id: null, name: 'Ohne Rubrik', icon: 'folder', tone: 5 };

// Verweis auf das Projekt, zu dem die Info gehört (Notizen aus Projekten): Antippen öffnet das Projekt
function ProjectLink({ id }) {
  const { projects, setView } = useApp();
  const p = projects.find((x) => x.id === id);
  if (!p) return null;
  return (
    <button type="button" className="chip plink" style={{ background: '#E1F0F1', color: '#0B5258', position: 'relative', zIndex: 2, border: 0, cursor: 'pointer', alignSelf: 'flex-start' }} title={`Zum Projekt ${p.name}`} onClick={() => setView('projekt', p.id)}>
      <Icon n={p.icon || 'briefcase'} size={13} />{p.name}
    </button>
  );
}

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
        {c.project_id && <ProjectLink id={c.project_id} />}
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
      {c.project_id && <ProjectLink id={c.project_id} />}
      <span className="muted small irow-meta">{files.length ? `${files.length} ${files.length === 1 ? 'Datei' : 'Dateien'}` : '–'} · {ago(c.updated_at)}</span>
      <label className="ib" title="Datei anhängen" aria-label="Datei anhängen" style={{ position: 'relative' }}>
        <Icon n="upload" size={18} />
        <input type="file" multiple onChange={(e) => { attach(e.target.files); e.target.value = ''; }} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
      </label>
    </div>
  );
}

// Alles an einer Stelle: anlegen, umbenennen, Symbol und Farbe, Reihenfolge, löschen
function RubricNote({ rubrics, infos, onClose }) {
  const { reload } = useApp();
  const [name, setName] = useState('');
  const [open, setOpen] = useState(null);
  const [delAsk, setDelAsk] = useState(null);
  const [err, setErr] = useState('');
  const run = async (fn) => { setErr(''); try { await fn(); await reload(); return true; } catch (e) { setErr(e.message === 'Gibt es schon.' ? 'Diesen Namen gibt es schon.' : e.message); return false; } };
  const used = (r) => infos.filter((c) => c.rubric_id === r.id).length;
  const move = (i, d) => {
    const ids = rubrics.map((r) => r.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run(() => api.put('/api/rubrics/order', { ids }));
  };

  return (
    <section className="card col note" style={{ padding: '18px 20px', gap: 12 }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Rubriken</h2><p className="muted" style={{ fontSize: 14, marginTop: 2 }}>Name anklicken zum Umbenennen. Mit dem Symbol änderst du Aussehen und Farbe, mit den Pfeilen die Reihenfolge.</p></div>
        <IconButton icon="x" label="Schließen" tone="flat" onClick={onClose} />
      </div>
      {rubrics.length === 0 && <Empty>Noch keine Rubriken. Lege unten die erste an, zum Beispiel „Listen“ oder „Zugänge“.</Empty>}
      {rubrics.map((r, i) => {
        const tone = PALETTE[r.tone] || PALETTE[5];
        return (
          <div key={r.id} className="col" style={{ borderTop: '1px solid #EADFB0', paddingTop: 8, gap: 8 }}>
            <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <button type="button" className="ib" aria-label={`Aussehen von ${r.name}`} title="Symbol und Farbe" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} style={{ background: tone[0], color: tone[1], borderColor: 'transparent' }}><Icon n={r.icon} size={20} /></button>
              <input className="ghost" style={{ fontSize: 16 }} aria-label={`Name von ${r.name}`} defaultValue={r.name} key={r.name} maxLength={40}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = r.name; e.currentTarget.blur(); } }}
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== r.name) run(() => api.patch(`/api/rubrics/${r.id}`, { name: v })).then((ok) => { if (!ok) e.target.value = r.name; }); else e.target.value = r.name; }} />
              <span className="muted small" style={{ flex: 'none' }}>{used(r)}</span>
              <IconButton icon="chevU" label="Nach oben" tone="flat" onClick={() => move(i, -1)} disabled={i === 0} size={18} />
              <IconButton icon="chevD" label="Nach unten" tone="flat" onClick={() => move(i, 1)} disabled={i === rubrics.length - 1} size={18} />
              <IconButton icon="trash" label={`${r.name} löschen`} tone="danger" onClick={() => setDelAsk(delAsk === r.id ? null : r.id)} pressed={delAsk === r.id} />
            </div>
            {open === r.id && (
              <div className="col" style={{ gap: 10, padding: '4px 0 6px 52px' }}>
                <div className="row" style={{ gap: 6 }}>
                  {ICONS.map((ic) => <button key={ic} type="button" className={`ib ${r.icon === ic ? 'on' : ''}`} aria-label={ic} aria-pressed={r.icon === ic} onClick={() => run(() => api.patch(`/api/rubrics/${r.id}`, { icon: ic }))}><Icon n={ic} size={18} /></button>)}
                </div>
                <div className="row" style={{ gap: 8 }}>
                  {PALETTE.map((p, ti) => <button key={ti} type="button" aria-label={`Farbe ${ti + 1}`} aria-pressed={r.tone === ti} onClick={() => run(() => api.patch(`/api/rubrics/${r.id}`, { tone: ti }))} style={{ width: 32, height: 32, borderRadius: '50%', border: r.tone === ti ? '3px solid #1C1F23' : '2px solid #fff', background: p[0], boxShadow: `inset 0 0 0 5px ${p[0]}, 0 0 0 1px ${p[1]}`, cursor: 'pointer', padding: 0 }}><span style={{ display: 'block', width: 12, height: 12, borderRadius: '50%', background: p[1], margin: 'auto' }} /></button>)}
                </div>
              </div>
            )}
            {delAsk === r.id && (
              <div className="warnbox row" style={{ justifyContent: 'space-between' }}>
                <span style={{ flex: '1 1 240px' }}>„{r.name}“ löschen? {used(r) > 0 ? `Die ${used(r)} ${used(r) === 1 ? 'Info bleibt' : 'Infos bleiben'} erhalten und steht dann ohne Rubrik.` : 'Keine Info ist betroffen.'}</span>
                <span className="row" style={{ gap: 8 }}><button className="btn" onClick={() => run(async () => { await api.del(`/api/rubrics/${r.id}`); setDelAsk(null); })}>Ja, löschen</button><button className="btn" onClick={() => setDelAsk(null)}>Abbrechen</button></span>
              </div>
            )}
          </div>
        );
      })}
      <form className="row" style={{ gap: 10, flexWrap: 'nowrap', borderTop: '1px solid #EADFB0', paddingTop: 12 }} onSubmit={(e) => { e.preventDefault(); const n = name.trim(); if (n) run(async () => { await api.post('/api/rubrics', { name: n, tone: rubrics.length % 5, icon: ICONS[rubrics.length % 6] }); setName(''); }); }}>
        <input className="inp" aria-label="Neue Rubrik" placeholder="Neue Rubrik, dann Enter" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <button className="ib go txt" type="submit" style={{ flex: 'none', minHeight: 48 }} disabled={!name.trim()}><Icon n="plus" size={18} />Anlegen</button>
      </form>
      {err && <div className="err" role="alert">{err}</div>}
    </section>
  );
}

export default function Infos() {
  const { cards, rubrics, projects, openNew, setView } = useApp();
  const [sel, setSel] = useState('all');
  const [q, setQ] = useState('');
  const [manage, setManage] = useState(false);
  const [mode, setModeS] = useState(() => localStorage.getItem('infosView') === 'list' ? 'list' : 'grid');
  const setMode = (m) => { setModeS(m); try { localStorage.setItem('infosView', m); } catch { /* egal */ } };
  const infos = cards.filter((c) => c.kind === 'info');
  const noneCount = infos.filter((c) => !c.rubric_id).length;
  const rOf = (c) => rubrics.find((r) => r.id === c.rubric_id);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const order = (c) => { const i = rubrics.findIndex((r) => r.id === c.rubric_id); return i < 0 ? 999 : i; };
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
      {manage && <RubricNote rubrics={rubrics} infos={infos} onClose={() => setManage(false)} />}
      {infos.length > 0 && list.length === 0 && <Empty>Nichts gefunden.</Empty>}
      {mode === 'grid'
        ? <div className="igrid">{list.map((c) => <InfoCard key={c.id} c={c} rubric={rOf(c)} />)}</div>
        : <section className="card" style={{ padding: '4px 16px' }}>{list.map((c) => <InfoRow key={c.id} c={c} rubric={rOf(c)} />)}</section>}
    </>
  );
}
