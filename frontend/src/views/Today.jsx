import { useApp, Chip, Who } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { SnoozeButton, PRESETS } from '../dates.jsx';
import { STATUS, WARN, GREY, BLUE, today, diff, fmt, dayLabel, annKey, fileLabel } from '../util.js';

// Karte mit Sofort-Aktionen: Haken = erledigt, Uhr = verschieben. Titel öffnet die Karte.
function HCard({ c, chips }) {
  const { openCard, actions } = useApp();
  return (
    <div className="hcard-row">
      <div style={{ flex: 1, minWidth: 0 }}>
        <button className="t" onClick={() => openCard(c.id)}>{c.title}</button>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <Who ids={c.person_ids} />
          {chips.map((m, i) => <Chip key={i} c={m[1]}>{m[0]}</Chip>)}
          {c.attachment_count > 0 && <Chip c={GREY}><Icon n="paperclip" size={14} />{fileLabel(c.attachment_count)}</Chip>}
        </div>
      </div>
      <div className="acts">
        {c.kind === 'task' && <SnoozeButton value={c.due_date} onPick={(d) => actions.snooze(c, d)} />}
        {c.kind === 'ann' && <SnoozeButton value={c.announce_date} presets={PRESETS.ann} label="Ansage verschieben" icon="calendar" onPick={(d) => actions.setDate(c, 'announce_date', d)} />}
        <IconButton icon="check" tone="ok" label={{ task: 'Erledigt', ann: 'Angesagt', agenda: 'Besprochen' }[c.kind]} onClick={() => actions.finish(c)} />
      </div>
    </div>
  );
}

function Section({ icon, label, sub, link, onLink, items, render }) {
  return (
    <section className="card" style={{ flex: '1 1 300px', padding: '18px 20px', minWidth: 0 }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', gap: 8 }}>
        <h2 className="row" style={{ fontSize: 17, fontWeight: 700, gap: 8, flexWrap: 'nowrap', minWidth: 0 }}>
          <Icon n={icon} size={20} style={{ color: '#0B5258' }} /><span>{label}</span>
          <span className="chip" style={{ minHeight: 22, padding: '0 8px', background: '#ECEBE6', color: '#3D434B' }}>{items.length}</span>
        </h2>
        <button className="link" style={{ whiteSpace: 'nowrap', flex: 'none' }} onClick={onLink}>{link}</button>
      </div>
      <p className="muted small" style={{ marginTop: 2 }}>{sub}</p>
      {items.map(render)}
      {items.length === 0 && <p className="muted" style={{ marginTop: 14, fontSize: 15, display: 'flex', gap: 8, alignItems: 'center' }}><Icon n="check" size={18} style={{ color: '#0B5258' }} />Nichts offen.</p>}
    </section>
  );
}

export default function Today() {
  const { cards, people, projects, setView, openNew } = useApp();
  const t = today();
  const tasks = cards.filter((c) => c.kind === 'task' && !c.archived);
  const follow = tasks.filter((c) => c.due_date && c.due_date <= t).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const waiting = tasks.filter((c) => c.status === 'gefragt');
  const anns = cards.filter((c) => c.kind === 'ann' && !c.archived).sort((a, b) => annKey(a).localeCompare(annKey(b)));
  const annSoon = anns.filter((c) => diff(annKey(c)) <= 3);
  const agenda = cards.filter((c) => c.kind === 'agenda' && !c.archived);
  const pName = (id) => projects.find((p) => p.id === id)?.name;
  const empty = cards.length === 0;

  return (
    <>
      {empty && (
        <section className="card" style={{ padding: '22px 24px' }}>
          <h2 style={{ fontSize: 19, fontWeight: 700 }}>Willkommen. Alles ist noch leer.</h2>
          <p className="muted" style={{ marginTop: 6, fontSize: 15, lineHeight: 1.5 }}>So kommst du in zwei Minuten los:</p>
          <ol style={{ margin: '12px 0 0', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 15, lineHeight: 1.5 }}>
            <li>Lege unter <button className="link" onClick={() => setView('personen')}>Personen</button> die Ältesten und DAG an. Sie lassen sich dann mit <b>@</b> oder per Tipp auf Karten wählen.</li>
            <li>Optional: Lege unter <button className="link" onClick={() => setView('projekte')}>Projekte</button> Bereiche wie Ältestenschaft an, mit oder ohne Enddatum.</li>
            <li>Erfasse die erste <button className="link" onClick={() => openNew('task')}>Aufgabe</button> oder <button className="link" onClick={() => openNew('ann')}>Bekanntmachung</button>. Ein Satz genügt, zum Beispiel „Kontenprüfung @Uwe nächste Woche“.</li>
          </ol>
          {people.length === 0 && <p className="muted small" style={{ marginTop: 14 }}>Es sind noch keine Personen angelegt.</p>}
        </section>
      )}
      <div className="row" style={{ alignItems: 'flex-start', gap: 18 }}>
        <Section icon="clock" label="Nachfassen" sub="Wiedervorlage heute oder überfällig" link="Alle" onLink={() => setView('aufgaben')} items={follow}
          render={(c) => <HCard key={c.id} c={c} chips={[...(c.project_id ? [[pName(c.project_id), BLUE]] : []), [STATUS[c.status][0], STATUS[c.status].slice(1)], [dayLabel(c.due_date), WARN]]} />} />
        <Section icon="megaphone" label="Bekanntmachungen" sub="E-Mail oder Ansage in den nächsten Tagen" link="Alle" onLink={() => setView('ann')} items={annSoon}
          render={(c) => <HCard key={c.id} c={c} chips={[...(c.mail_by ? [[`E-Mail bis ${fmt(c.mail_by)}`, WARN]] : []), ...(c.announce_date ? [[`Ansage ${fmt(c.announce_date)}`, GREY]] : [])]} />} />
        <Section icon="meeting" label="Ältestenbesprechung" sub={`${agenda.length} Punkte offen`} link="Öffnen" onLink={() => setView('agenda')} items={agenda.slice(0, 4)}
          render={(c) => <HCard key={c.id} c={c} chips={c.ref ? [[c.ref, BLUE]] : []} />} />
        <Section icon="repeat" label="Wartet auf Rückmeldung" sub="Du hast gefragt, die Antwort steht aus" link="Alle" onLink={() => setView('aufgaben')} items={waiting}
          render={(c) => <HCard key={c.id} c={c} chips={[...(c.due_date ? [[dayLabel(c.due_date), diff(c.due_date) <= 0 ? WARN : GREY]] : [])]} />} />
      </div>
    </>
  );
}
