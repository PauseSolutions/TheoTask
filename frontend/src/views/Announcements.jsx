import { notePlain } from '../richtext.js';
import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Who, FilesChip, SectionTitle, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { SnoozeButton, PRESETS } from '../dates.jsx';
import { WARN, BLUE, diff, fmt, rel, annKey, buildMail, thursdayOfWeek } from '../util.js';

// Kommt selten vor, deshalb nur auf Knopfdruck: Bekanntmachungen ankreuzen, Text kopieren, archivieren
function MailDialog({ open, onClose }) {
  const { template, reload, toast, setView } = useApp();
  const [sel, setSel] = useState(() => open.filter((c) => c.mail_by).map((c) => c.id));
  const [msg, setMsg] = useState('');
  const selected = open.filter((c) => sel.includes(c.id));
  const mail = template ? buildMail(template, [...selected].sort((a, b) => (a.announce_date || '9999').localeCompare(b.announce_date || '9999'))) : '';
  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((i) => i !== id) : [...sel, id]);

  async function copyAndArchive() {
    const ids = selected.map((c) => c.id);
    try { await navigator.clipboard.writeText(mail); } catch { setMsg('Kopieren nicht möglich. Text markieren, dann Strg+C. Es wurde nichts archiviert.'); return; }
    const day = thursdayOfWeek();
    await api.post('/api/cards/bulk', { ids, patch: { archived: true, done_on: day } });
    await reload();
    onClose();
    toast({
      text: `${ids.length} ${ids.length === 1 ? 'Bekanntmachung' : 'Bekanntmachungen'} kopiert und als angesagt am ${fmt(day)} archiviert`,
      action: 'Rückgängig',
      onAction: async () => { await api.post('/api/cards/bulk', { ids, patch: { archived: false, done_on: null } }); await reload(); },
    });
  }

  return (
    <div className="overlay" style={{ zIndex: 30 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog col" style={{ width: 760, gap: 16 }} role="dialog" aria-label="E-Mail-Text erzeugen" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <div><h2 style={{ fontSize: 20, fontWeight: 700 }}>E-Mail-Text erzeugen</h2><p className="muted" style={{ fontSize: 14, marginTop: 2 }}>Wähle die Bekanntmachungen, der Text entsteht daneben.</p></div>
          <IconButton icon="x" label="Schließen (Esc)" tone="flat" onClick={onClose} />
        </div>
        {open.length === 0 ? <Empty>Keine offenen Bekanntmachungen.</Empty> : (
          <div className="row" style={{ alignItems: 'flex-start', gap: 20 }}>
            <div className="col" style={{ flex: '1 1 300px', minWidth: 0, gap: 8 }}>
              <div className="row" style={{ gap: 8 }}>
                <button type="button" className="ib txt" onClick={() => setSel(open.filter((c) => c.mail_by).map((c) => c.id))}><Icon n="mail" size={16} />Mit E-Mail</button>
                <button type="button" className="ib txt" onClick={() => setSel(open.map((c) => c.id))}>Alle</button>
                <button type="button" className="ib txt" onClick={() => setSel([])}>Keine</button>
              </div>
              {open.map((c) => (
                <label key={c.id} className="row" style={{ gap: 12, flexWrap: 'nowrap', padding: '10px 12px', border: '1px solid #E3E1DA', borderRadius: 12, cursor: 'pointer', background: sel.includes(c.id) ? '#E1F0F1' : '#fff' }}>
                  <input type="checkbox" checked={sel.includes(c.id)} onChange={() => toggle(c.id)} style={{ width: 20, height: 20, accentColor: '#0E6B73', flex: 'none' }} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 15, fontWeight: 600, lineHeight: 1.35 }}>{c.title}</span>
                    <span className="muted small">{c.announce_date ? `Ansage ${fmt(c.announce_date)}` : 'Ansage offen'}{c.mail_by ? ` · E-Mail raus bis ${fmt(c.mail_by)}` : ''}</span>
                  </span>
                </label>
              ))}
            </div>
            <div className="col" style={{ flex: '1.2 1 320px', minWidth: 0, gap: 10 }}>
              {selected.length === 0
                ? <div className="muted" style={{ padding: 24, border: '1px dashed #CFCCC1', borderRadius: 12, fontSize: 15, textAlign: 'center' }}>Hake links mindestens eine Bekanntmachung an.</div>
                : <textarea className="ta" readOnly aria-label="Erzeugter E-Mail-Text" style={{ minHeight: 280 }} value={mail} />}
              <button type="button" className="ib go txt" style={{ minHeight: 48 }} disabled={selected.length === 0} onClick={copyAndArchive}><Icon n="mail" size={20} />Kopieren und als angesagt archivieren</button>
              {msg && <span className="err">{msg}</span>}
              <p className="muted small" style={{ lineHeight: 1.5 }}>Der Text landet in der Zwischenablage. Die gewählten Bekanntmachungen gelten als angesagt am Donnerstag dieser Woche und wandern ins Archiv. Rückgängig geht gleich danach.</p>
              <div><button type="button" className="link" onClick={() => { onClose(); setView('vorlage'); }}>Vorlage anpassen</button></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Announcements() {
  const { cards, openCard, openNew, setView, actions } = useApp();
  const [mailOpen, setMailOpen] = useState(false);

  const open = cards.filter((c) => c.kind === 'ann' && !c.archived).sort((a, b) => annKey(a).localeCompare(annKey(b)));
  const groups = [
    ['Jetzt dran', open.filter((c) => diff(annKey(c)) <= 3)],
    ['In den nächsten Wochen', open.filter((c) => diff(annKey(c)) > 3 && diff(annKey(c)) <= 30)],
    ['Später', open.filter((c) => diff(annKey(c)) > 30)],
  ].filter(([, l]) => l.length);

  return (
    <>
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="ib txt" style={{ minHeight: 44 }} onClick={() => setMailOpen(true)}><Icon n="mail" size={18} />E-Mail-Text erzeugen</button>
      </div>
      {mailOpen && <MailDialog open={open} onClose={() => setMailOpen(false)} />}

      {open.length === 0 && <Empty>Keine offenen Bekanntmachungen. <button className="link" onClick={() => openNew('ann')}>Bekanntmachung erfassen</button></Empty>}
      {groups.map(([label, list]) => (
        <section key={label} className="col" style={{ gap: 10 }}>
          <SectionTitle>{label} · {list.length}</SectionTitle>
          {list.map((c) => {
            const hot = diff(annKey(c)) <= 3;
            return (
              <div key={c.id} className="card row" style={{ padding: '16px 20px', gap: 20, borderColor: hot ? '#E0A66A' : '#E3E1DA' }}>
                <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                  <button className="t" onClick={() => openCard(c.id)}>{c.title}</button>
                  {c.note && <p className="muted" style={{ marginTop: 6, fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{notePlain(c.note)}</p>}
                  <div className="row" style={{ gap: 8, marginTop: 10 }}><Who ids={c.person_ids} /><Chip c={BLUE}>{c.channel}</Chip><FilesChip n={c.attachment_count} /></div>
                </div>
                <div className="row" style={{ gap: 22, flex: '0 0 auto' }}>
                  {c.mail_by && <div><div className="muted small" style={{ fontWeight: 600 }}>E-Mail raus bis</div><div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{fmt(c.mail_by)}</div><div className="small" style={{ color: hot ? WARN[1] : '#5A616B' }}>{rel(diff(c.mail_by))}</div></div>}
                  <div><div className="muted small" style={{ fontWeight: 600 }}>Ansage am</div><div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{c.announce_date ? fmt(c.announce_date) : 'offen'}</div>{c.announce_date && <div className="muted small">{rel(diff(c.announce_date))}</div>}</div>
                </div>
                <div className="acts">
                  <SnoozeButton value={c.mail_by} presets={PRESETS.mail} label="E-Mail raus bis" icon="mail" onPick={(d) => actions.setDate(c, 'mail_by', d)} />
                  <SnoozeButton value={c.announce_date} presets={PRESETS.ann} label="Ansage am" icon="calendar" onPick={(d) => actions.setDate(c, 'announce_date', d)} />
                  <IconButton icon="check" tone="ok" label="Angesagt" onClick={() => actions.finish(c)} />
                </div>
              </div>
            );
          })}
        </section>
      ))}
      <div><button className="link" onClick={() => setView('archiv')}>Angesagte Bekanntmachungen im Archiv ansehen · {cards.filter((c) => c.kind === 'ann' && c.archived).length}</button></div>
    </>
  );
}
