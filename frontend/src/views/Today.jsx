import { useApp, Chip, Who, FilesChip, Empty } from '../ctx.jsx';
import { STATUS, WARN, GREY, BLUE, today, diff, fmt, dayLabel, annKey, fileLabel } from '../util.js';

function HCard({ c, chips }) {
  const { openCard } = useApp();
  return (
    <button className="card hcard" onClick={() => openCard(c.id)}>
      <span className="ti">{c.title}</span>
      <span className="row" style={{ gap: 8, marginTop: 8 }}>
        <Who ids={c.person_ids} />
        {chips.map((m, i) => <Chip key={i} c={m[1]}>{m[0]}</Chip>)}
        {c.attachment_count > 0 && <Chip c={GREY}>{fileLabel(c.attachment_count)}</Chip>}
      </span>
    </button>
  );
}

function Section({ label, sub, link, onLink, items, render }) {
  return (
    <section className="card" style={{ flex: '1 1 300px', padding: '18px 20px', minWidth: 0 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 17, fontWeight: 700 }}>{label} · {items.length}</h2><button className="link" onClick={onLink}>{link}</button></div>
      <p className="muted small" style={{ marginTop: 2 }}>{sub}</p>
      {items.map(render)}
      {items.length === 0 && <p className="muted" style={{ marginTop: 14, fontSize: 15 }}>Nichts offen.</p>}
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
            <li>Lege unter <button className="link" onClick={() => setView('personen')}>Personen</button> die Ältesten und DAG an. Sie lassen sich dann auf Karten auswählen.</li>
            <li>Optional: Lege unter <button className="link" onClick={() => setView('projekte')}>Projekte</button> Bereiche wie Ältestenschaft oder Dienstkomitee an.</li>
            <li>Erfasse die erste <button className="link" onClick={() => openNew('task')}>Aufgabe</button> oder <button className="link" onClick={() => openNew('ann')}>Bekanntmachung</button>.</li>
          </ol>
          {people.length === 0 && <p className="muted small" style={{ marginTop: 14 }}>Es sind noch keine Personen angelegt.</p>}
        </section>
      )}
      <div className="row" style={{ alignItems: 'flex-start', gap: 18 }}>
        <Section label="Nachfassen" sub="Wiedervorlage heute oder überfällig" link="Alle Aufgaben" onLink={() => setView('aufgaben')} items={follow}
          render={(c) => <HCard key={c.id} c={c} chips={[...(c.project_id ? [[pName(c.project_id), BLUE]] : []), [STATUS[c.status][0], STATUS[c.status].slice(1)], [`Wiedervorlage ${dayLabel(c.due_date)}`, WARN]]} />} />
        <Section label="Bekanntmachungen" sub="E-Mail oder Ansage in den nächsten Tagen" link="Alle ansehen" onLink={() => setView('ann')} items={annSoon}
          render={(c) => <HCard key={c.id} c={c} chips={[...(c.mail_by ? [[`E-Mail bis ${fmt(c.mail_by)}`, WARN]] : []), ...(c.announce_date ? [[`Ansage ${fmt(c.announce_date)}`, GREY]] : [])]} />} />
        <Section label="Ältestenbesprechung" sub={`${agenda.length} Punkte offen`} link="Agenda öffnen" onLink={() => setView('agenda')} items={agenda.slice(0, 4)}
          render={(c) => <HCard key={c.id} c={c} chips={c.ref ? [[c.ref, BLUE]] : []} />} />
        <Section label="Wartet auf Rückmeldung" sub="Du hast gefragt, die Antwort steht aus" link="Alle Aufgaben" onLink={() => setView('aufgaben')} items={waiting}
          render={(c) => <HCard key={c.id} c={c} chips={[...(c.due_date ? [[`Wiedervorlage ${dayLabel(c.due_date)}`, diff(c.due_date) <= 0 ? WARN : GREY]] : [])]} />} />
      </div>
    </>
  );
}
