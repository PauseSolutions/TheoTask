import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Who, FilesChip, SectionTitle, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { SnoozeButton, PRESETS } from '../dates.jsx';
import { WARN, BLUE, diff, fmt, rel, annKey, buildMail, thursdayOfWeek } from '../util.js';

export default function Announcements() {
  const { cards, template, reload, openCard, openNew, setView, actions } = useApp();
  const [sel, setSel] = useState([]);
  const [msg, setMsg] = useState('');
  const [batch, setBatch] = useState(null);

  const open = cards.filter((c) => c.kind === 'ann' && !c.archived).sort((a, b) => annKey(a).localeCompare(annKey(b)));
  const selected = open.filter((c) => sel.includes(c.id));
  const mail = template ? buildMail(template, [...selected].sort((a, b) => (a.announce_date || '9999').localeCompare(b.announce_date || '9999'))) : '';
  const groups = [
    ['Jetzt dran', open.filter((c) => diff(annKey(c)) <= 3)],
    ['In den nächsten Wochen', open.filter((c) => diff(annKey(c)) > 3 && diff(annKey(c)) <= 30)],
    ['Später', open.filter((c) => diff(annKey(c)) > 30)],
  ].filter(([, l]) => l.length);

  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((i) => i !== id) : [...sel, id]);

  async function copyAndArchive() {
    const ids = selected.map((c) => c.id);
    try {
      await navigator.clipboard.writeText(mail);
    } catch {
      setMsg('Kopieren nicht möglich. Text markieren, dann Strg+C. Es wurde nichts archiviert.');
      return;
    }
    await api.post('/api/cards/bulk', { ids, patch: { archived: true, done_on: thursdayOfWeek() } });
    setSel([]); setMsg('');
    setBatch({ ids, day: thursdayOfWeek() });
    await reload();
  }
  async function undo() {
    await api.post('/api/cards/bulk', { ids: batch.ids, patch: { archived: false, done_on: null } });
    setSel(batch.ids); setBatch(null);
    await reload();
  }

  return (
    <>
      <section className="card col" style={{ padding: '18px 20px', gap: 12, borderColor: '#0E6B73' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>E-Mail-Text erzeugen</h2>
            <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>{selected.length ? `${selected.length} ausgewählt. Der Text unten ist fertig zum Einfügen in die E-Mail.` : 'Kreuze unten die Bekanntmachungen an, die in die E-Mail sollen.'}</p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="ib txt" onClick={() => setSel(open.filter((c) => c.mail_by).map((c) => c.id))}><Icon n="tasks" size={18} />Alle mit E-Mail</button>
            <IconButton icon="x" label="Auswahl leeren" onClick={() => setSel([])} />
          </div>
        </div>
        {batch && (
          <div className="banner row" style={{ justifyContent: 'space-between' }}>
            <span style={{ flex: '1 1 300px' }}>{batch.ids.length} {batch.ids.length === 1 ? 'Bekanntmachung' : 'Bekanntmachungen'} kopiert und als angesagt am {fmt(batch.day)} archiviert. Der Text liegt in der Zwischenablage.</span>
            <button className="btn" onClick={undo}>Rückgängig</button>
          </div>
        )}
        {selected.length > 0 && (
          <>
            <textarea className="ta" readOnly aria-label="Erzeugter E-Mail-Text" style={{ minHeight: 220 }} value={mail} />
            <div className="row" style={{ gap: 12 }}>
              <button className="ib go txt" style={{ minHeight: 48, padding: '0 20px' }} onClick={copyAndArchive}><Icon n="mail" size={20} />Kopieren und als angesagt archivieren</button>
              <span className="err">{msg}</span>
              <button className="link" onClick={() => setView('vorlage')}>Vorlage anpassen</button>
            </div>
            <p className="muted small" style={{ lineHeight: 1.5 }}>Beim Kopieren landet der Text in der Zwischenablage. Die gewählten Bekanntmachungen gelten dann als angesagt am Donnerstag dieser Woche und verschwinden ins Archiv.</p>
          </>
        )}
      </section>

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
                  {c.note && <p className="muted" style={{ marginTop: 6, fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{c.note}</p>}
                  <div className="row" style={{ gap: 8, marginTop: 10 }}><Who ids={c.person_ids} /><Chip c={BLUE}>{c.channel}</Chip><FilesChip n={c.attachment_count} /></div>
                </div>
                <div className="row" style={{ gap: 22, flex: '0 0 auto' }}>
                  {c.mail_by && <div><div className="muted small" style={{ fontWeight: 600 }}>E-Mail bis</div><div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{fmt(c.mail_by)}</div><div className="small" style={{ color: hot ? WARN[1] : '#5A616B' }}>{rel(diff(c.mail_by))}</div></div>}
                  <div><div className="muted small" style={{ fontWeight: 600 }}>Ansage am</div><div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{c.announce_date ? fmt(c.announce_date) : 'offen'}</div>{c.announce_date && <div className="muted small">{rel(diff(c.announce_date))}</div>}</div>
                </div>
                <div className="acts">
                  <IconButton icon="mail" label={sel.includes(c.id) ? 'Aus der E-Mail nehmen' : 'In die E-Mail aufnehmen'} pressed={sel.includes(c.id)} onClick={() => toggle(c.id)} />
                  <SnoozeButton value={c.mail_by} presets={PRESETS.mail} label="E-Mail bis" icon="clock" onPick={(d) => actions.setDate(c, 'mail_by', d)} />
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
