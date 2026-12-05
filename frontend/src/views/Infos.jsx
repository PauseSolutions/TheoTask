import { useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { FileTile, isImage } from '../files.jsx';
import { PALETTE, WARN, ago } from '../util.js';

const RUBRICS = [
  ['Listen', 'list', PALETTE[0]],
  ['Anweisungen', 'book', PALETTE[1]],
  ['Zugänge', 'key', PALETTE[3]],
  ['Sicherheit', 'shield', PALETTE[2]],
  ['Finanzen', 'wallet', PALETTE[4]],
];
const R = Object.fromEntries(RUBRICS.map(([n, i, c]) => [n, { icon: i, tone: c }]));

function InfoCard({ c }) {
  const { openCard, reload, toast } = useApp();
  const [drop, setDrop] = useState(false);
  const r = R[c.rubric] || R.Anweisungen;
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
      <div className="cover" style={{ background: r.tone[0], color: r.tone[1] }}>
        {cover
          ? <img src={`/api/attachments/${cover.id}?inline=1`} alt="" loading="lazy" />
          : <Icon n={r.icon} size={54} style={{ opacity: 0.55 }} />}
        {c.confidential && <span className="chip over" style={{ position: 'absolute', top: 10, right: 10, background: WARN[0], color: WARN[1] }}><Icon n="lock" size={14} />Vertraulich</span>}
      </div>
      <div className="col" style={{ padding: '14px 16px 12px', gap: 8, flex: 1 }}>
        <div className="row" style={{ gap: 6, color: r.tone[1], fontSize: 12, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}>
          <Icon n={r.icon} size={14} />{c.rubric}
        </div>
        <button className="t stretch clamp2" style={{ fontSize: 17, fontWeight: 700 }} onClick={() => openCard(c.id)}>{c.title}</button>
        {c.note && <p className="muted clamp2" style={{ fontSize: 14, lineHeight: 1.5 }}>{c.note}</p>}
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

export default function Infos() {
  const { cards, openNew } = useApp();
  const [rubric, setRubric] = useState(null);
  const [q, setQ] = useState('');
  const infos = cards.filter((c) => c.kind === 'info');

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return infos
      .filter((c) => (!rubric || c.rubric === rubric) && (!t || `${c.title} ${c.note} ${(c.files || []).map((f) => f.filename).join(' ')}`.toLowerCase().includes(t)))
      .sort((a, b) => RUBRICS.findIndex((x) => x[0] === a.rubric) - RUBRICS.findIndex((x) => x[0] === b.rubric) || a.title.localeCompare(b.title, 'de'));
  }, [infos, rubric, q]);

  if (infos.length === 0) {
    return (
      <section className="card col" style={{ padding: '48px 24px', alignItems: 'center', textAlign: 'center', gap: 14 }}>
        <span style={{ width: 84, height: 84, borderRadius: 24, background: '#E1F0F1', color: '#0B5258', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="folder" size={42} /></span>
        <h2 style={{ fontSize: 20, fontWeight: 700 }}>Hier sammelst du, was du oft brauchst</h2>
        <p className="muted" style={{ fontSize: 15, lineHeight: 1.55, maxWidth: 460 }}>Gruppenlisten, Anweisungen, Zugänge, Kontoprüfungen. Lege eine Info an und ziehe Dateien einfach darauf.</p>
        <button className="ib go txt" style={{ minHeight: 48, padding: '0 22px' }} onClick={() => openNew('info')}><Icon n="plus" size={20} />Erste Info anlegen</button>
      </section>
    );
  }

  return (
    <>
      <div className="row" style={{ gap: 12 }}>
        <label className="searchbox"><Icon n="search" size={18} style={{ color: '#5A616B' }} /><input aria-label="Infos durchsuchen" placeholder="Infos und Dateien durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <button className="ib go txt" style={{ minHeight: 44, padding: '0 18px' }} onClick={() => openNew('info')}><Icon n="plus" size={20} />Neue Info</button>
      </div>
      <div className="row" style={{ gap: 8 }} role="tablist" aria-label="Rubrik">
        <button type="button" role="tab" aria-selected={!rubric} className={`tab ${!rubric ? 'tabon' : ''}`} onClick={() => setRubric(null)}>Alle · {infos.length}</button>
        {RUBRICS.map(([n, icon]) => {
          const cnt = infos.filter((c) => c.rubric === n).length;
          if (!cnt && rubric !== n) return null;
          return (
            <button key={n} type="button" role="tab" aria-selected={rubric === n} className={`tab ${rubric === n ? 'tabon' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }} onClick={() => setRubric(rubric === n ? null : n)}>
              <Icon n={icon} size={16} />{n} · {cnt}
            </button>
          );
        })}
      </div>
      {list.length === 0 && <Empty>Nichts gefunden.</Empty>}
      <div className="igrid">{list.map((c) => <InfoCard key={c.id} c={c} />)}</div>
    </>
  );
}
