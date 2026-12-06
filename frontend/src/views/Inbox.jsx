import { useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Who, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { PRESETS, SnoozeButton } from '../dates.jsx';
import { parseQuick } from '../quick.js';
import { BLUE, WARN, fmt, ago } from '../util.js';

// Inbox: schnell etwas hineinschreiben, später mit einem Tipp einen Termin (Wiedervorlage) setzen.
// Aufgaben ohne Wiedervorlage landen hier, mit Termin verschwinden sie und stehen unter Aufgaben und Heute.
export default function Inbox() {
  const { cards, people, projects, me, reload, toast, actions, openCard, openFollowUp } = useApp();
  const [text, setText] = useState('');
  const [mine, setMine] = useState(true);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);

  const open = cards.filter((c) => c.kind === 'task' && !c.archived && !c.due_date);
  const list = useMemo(() => open
    .filter((c) => !mine || !me || c.person_ids.length === 0 || c.person_ids.includes(me.id))
    .sort((a, b) => b.id - a.id), [open, mine, me]);
  const pName = (id) => projects.find((p) => p.id === id)?.name;

  async function add(e) {
    e.preventDefault();
    const p = parseQuick(text, people, projects);
    if (!p.title || busy) return;
    setBusy(true);
    try {
      const body = { kind: 'task', title: p.title, person_ids: p.personIds.length ? p.personIds : (me ? [me.id] : []) };
      if (p.projectId) body.project_id = p.projectId;
      if (p.date) body.due_date = p.date;
      await api.post('/api/cards', body);
      await reload();
      setText('');
      if (p.date) toast({ text: `Mit Termin ${fmt(p.date)} angelegt, steht unter Aufgaben` });
    } catch (er) { toast({ text: er.message }); } finally { setBusy(false); ref.current?.focus(); }
  }

  return (
    <>
      <form className="card row" style={{ padding: 12, gap: 10, flexWrap: 'nowrap' }} onSubmit={add}>
        <input ref={ref} className="inp" style={{ fontSize: 18, minHeight: 52, border: 0, flex: 1, minWidth: 0 }} autoFocus aria-label="In die Inbox schreiben" maxLength={500}
          placeholder="Was geht dir durch den Kopf? Enter speichert." value={text} onChange={(e) => setText(e.target.value)} />
        <button className="ib go" type="submit" aria-label="In die Inbox" disabled={!text.trim() || busy} style={{ minHeight: 52, minWidth: 52 }}><Icon n="plus" size={22} /></button>
      </form>
      <p className="muted small" style={{ lineHeight: 1.6, marginTop: -8 }}>Tippe es einfach hinein, einsortieren kannst du später. <b>@</b>Person, <b>#</b>Projekt und ein Datum wie <b>morgen</b> oder <b>Freitag</b> erkennt die Inbox auch gleich.</p>

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: '#5A616B' }}>Ohne Termin · {list.length}</h2>
        {me && <button type="button" className={`ib txt ${mine ? '' : 'on'}`} aria-pressed={!mine} onClick={() => setMine(!mine)}>{mine ? 'Auch Aufgaben der anderen zeigen' : 'Nur meine zeigen'}</button>}
      </div>

      {list.length === 0 && <Empty>{open.length ? 'Nichts offen, was dir gehört. Alles hat einen Termin oder liegt bei anderen.' : 'Die Inbox ist leer. Alles hat einen Termin.'}</Empty>}
      {list.map((c) => (
        <div key={c.id} className="card col" style={{ padding: '14px 18px', gap: 10 }}>
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <button className="t" onClick={() => openCard(c.id)}>{c.title}</button>
              <div className="row" style={{ gap: 8, marginTop: 6 }}>
                <Who ids={c.person_ids} />
                {c.project_id && <Chip c={BLUE}>{pName(c.project_id)}</Chip>}
                {c.person_ids.length === 0 && <Chip c={WARN}>Noch niemand zugewiesen</Chip>}
                <span className="muted small">{ago(c.created_at || c.updated_at)}</span>
              </div>
            </div>
            <div className="acts">
              <IconButton icon="chat" label="Nachfragen (WhatsApp, E-Mail)" onClick={() => openFollowUp(c)} />
              <IconButton icon="check" tone="ok" label="Erledigt" onClick={() => actions.finish(c)} />
            </div>
          </div>
          <div className="row" style={{ gap: 6 }} role="group" aria-label="Termin setzen">
            <span className="muted small" style={{ fontWeight: 700, marginRight: 2 }}>Termin</span>
            {PRESETS.follow.slice(0, 4).map(([label, get]) => (
              <button key={label} type="button" className="tab" onClick={() => actions.snooze(c, get())}>{label}</button>
            ))}
            <SnoozeButton value={null} onPick={(d) => actions.snooze(c, d)} icon="calendar" label="Anderes Datum" />
          </div>
        </div>
      ))}
    </>
  );
}
