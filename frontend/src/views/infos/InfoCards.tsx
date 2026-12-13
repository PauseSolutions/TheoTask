import type { Card, Rubric } from '../../../../shared/types.ts';
import { notePlain } from '../../richtext.ts';
import { useState } from 'react';
import { api } from '../../api.ts';
import { useApp } from '../../ctx.tsx';
import { Icon } from '../../icons.tsx';
import { FileTile, isImage, useFileDrop } from '../../files.tsx';
import { PALETTE, WARN, ago, errMsg } from '../../util.ts';

const NONE = { id: null, name: 'Ohne Rubrik', icon: 'folder', tone: 5 };

export function ProjectLink({ id }: { id: number }) {
  const { projects, setView } = useApp();
  const p = projects.find((x) => x.id === id);
  if (!p) return null;
  return (
    <button type="button" className="chip plink" style={{ background: '#E1F0F1', color: '#0B5258', position: 'relative', zIndex: 2, border: 0, cursor: 'pointer', alignSelf: 'flex-start' }} title={`Zum Projekt ${p.name}`} onClick={() => setView('projekt', p.id)}>
      <Icon n={p.icon || 'briefcase'} size={13} />{p.name}
    </button>
  );
}

export function InfoCard({ c, rubric }: { c: Card; rubric: Rubric | undefined }) {
  const { openCard, reload, toast } = useApp();
  const [drop, setDrop] = useState(false);
  const r = rubric || NONE;
  const tone = PALETTE[r.tone] || PALETTE[5];
  const files = c.files || [];
  const cover = files.find(isImage);

  const attach = async (list: FileList | File[] | null) => {
    const arr = Array.from(list || []);
    if (!arr.length) return;
    try {
      await api.upload(`/api/cards/${c.id}/attachments`, arr);
      await reload();
      toast({ text: arr.length === 1 ? `„${arr[0]?.name}“ angehängt` : `${arr.length} Dateien angehängt` });
    } catch (e) { toast({ text: errMsg(e) }); }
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

export function InfoRow({ c, rubric }: { c: Card; rubric: Rubric | undefined }) {
  const { openCard, reload, toast } = useApp();
  const r = rubric || NONE;
  const tone = PALETTE[r.tone] || PALETTE[5];
  const files = c.files || [];
  const attach = async (list: FileList | File[] | null) => {
    const arr = Array.from(list || []);
    if (!arr.length) return;
    try { await api.upload(`/api/cards/${c.id}/attachments`, arr); await reload(); toast({ text: arr.length === 1 ? `„${arr[0]?.name}“ angehängt` : `${arr.length} Dateien angehängt` }); } catch (e) { toast({ text: errMsg(e) }); }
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
