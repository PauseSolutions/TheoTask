import type { Card, Rubric } from '../../../../shared/types.ts';
import { useState } from 'react';
import { api } from '../../api.ts';
import { useApp, Empty } from '../../ctx.tsx';
import { Icon, IconButton } from '../../icons.tsx';
import { PALETTE, errMsg } from '../../util.ts';

const ICONS = ['list', 'book', 'key', 'shield', 'wallet', 'folder', 'mail', 'people', 'briefcase', 'tag', 'lock', 'calendar', 'megaphone', 'file', 'image', 'link'];

export default function RubricManager({ rubrics, infos, onClose }: { rubrics: Rubric[]; infos: Card[]; onClose: () => void }) {
  const { reload } = useApp();
  const [name, setName] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [delAsk, setDelAsk] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); await reload(); return true; } catch (e) { const m = errMsg(e); setErr(m === 'Gibt es schon.' ? 'Diesen Namen gibt es schon.' : m); return false; } };
  const used = (r: Rubric) => infos.filter((c) => c.rubric_id === r.id).length;
  const move = (i: number, d: number) => {
    const ids = rubrics.map((r) => r.id);
    const j = i + d;
    const a = ids[i]; const b = ids[j];
    if (a === undefined || b === undefined) return;
    ids[i] = b; ids[j] = a;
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
