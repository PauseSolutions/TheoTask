import { useState } from 'react';
import { useApp, Empty, SectionTitle } from '../ctx.jsx';
import { Icon } from '../icons.jsx';
import { splitEvents } from '../calendar.js';
import { EventRow } from './ProjectDetail.jsx';

// Alle Termine eines Projekts als Liste: kommende zuerst, vergangene darunter.
// Auf der Projektseite stehen nur die nächsten, damit sie übersichtlich bleibt.
export default function ProjectEvents() {
  const { projects, cards, viewParam, setView, openCard, openNew } = useApp();
  const [showPast, setShowPast] = useState(true);
  const p = projects.find((x) => x.id === viewParam);
  if (!p) {
    return (
      <>
        <Empty>Dieses Projekt gibt es nicht (mehr).</Empty>
        <div><button className="link" onClick={() => setView('projekte')}>Zurück zu den Projekten</button></div>
      </>
    );
  }
  const { upcoming, past } = splitEvents(cards.filter((c) => c.kind === 'event' && c.project_id === p.id));
  return (
    <div className="pd">
      <button type="button" className="link pd-back" onClick={() => setView('projekt', p.id)}><Icon n="chevL" size={16} />Zurück zu {p.name}</button>
      <div className="row" style={{ justifyContent: 'space-between', gap: 10 }}>
        <h2 className="pd-name" style={{ margin: 0 }}>Termine · {p.name}</h2>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="ib go txt" onClick={() => openNew('event', { project_id: p.id })}><Icon n="plus" size={18} />Termin</button>
          <button type="button" className="ib txt" onClick={() => setView('kalender', p.id)}><Icon n="calendar" size={18} />Kalender</button>
        </div>
      </div>
      <section className="col pe-list" style={{ gap: 10 }} aria-label="Kommende Termine">
        <SectionTitle>Kommende · {upcoming.length}</SectionTitle>
        {upcoming.length === 0 && <div className="card pd-empty"><span>Keine kommenden Termine.</span></div>}
        {upcoming.map((c) => <EventRow key={c.id} c={c} onOpen={() => openCard(c.id)} />)}
      </section>
      {past.length > 0 && (
        <section className="col pe-list" style={{ gap: 10 }} aria-label="Vergangene Termine">
          <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
            <SectionTitle>Vergangene · {past.length}</SectionTitle>
            <button type="button" className="link" onClick={() => setShowPast(!showPast)}>{showPast ? 'Ausblenden' : 'Anzeigen'}</button>
          </div>
          {showPast && past.map((c) => <EventRow key={c.id} c={c} past onOpen={() => openCard(c.id)} />)}
        </section>
      )}
    </div>
  );
}
