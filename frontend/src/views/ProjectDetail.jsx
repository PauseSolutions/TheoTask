import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Empty, SectionTitle } from '../ctx.jsx';
import { Icon } from '../icons.jsx';
import { SnoozeButton, PRESETS } from '../dates.jsx';
import Entry from '../Entry.jsx';
import Calendar from './Calendar.jsx';
import { ProjectIconButton, periodText } from './Projects.jsx';
import { notePlain } from '../richtext.js';
import { splitEvents, eventSpan, projectSpan } from '../calendar.js';
import { PALETTE, WARN, GREY, TEAL, remaining, fmt, today, ago, fileLabel, HIDDEN_TITLE } from '../util.js';

const shortDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
const dayBlock = (iso) => { const d = new Date(`${iso}T12:00:00`); return [d.toLocaleDateString('de-DE', { month: 'short' }).replace('.', ''), d.getDate()]; };

// Ein Projekt komplett im Blick: alle Aufgaben, Notizen (Kontaktdaten, Absprachen, Dokumente) und Termine an einem Ort.
// Notizen sind Infos mit Verweis auf das Projekt und stehen auch unter Infos.
export default function ProjectDetail() {
  const { projects, cards, viewParam, setView, openCard, openNew, reload, toast, discreet } = useApp();
  const [showDone, setShowDone] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [rename, setRename] = useState(false);
  const p = projects.find((x) => x.id === viewParam);

  if (!p) {
    return (
      <>
        <Empty>Dieses Projekt gibt es nicht (mehr).</Empty>
        <div><button className="link" onClick={() => setView('projekte')}>Zurück zu den Projekten</button></div>
      </>
    );
  }

  const index = Math.max(0, projects.findIndex((x) => x.id === p.id));
  const tone = PALETTE[index % 5];
  const mine = cards.filter((c) => c.project_id === p.id);
  const t = today();
  const byDue = (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999') || a.id - b.id;
  const open = mine.filter((c) => c.kind === 'task' && !c.archived).sort(byDue);
  const done = mine.filter((c) => c.kind === 'task' && c.archived).sort((a, b) => (b.done_on || '').localeCompare(a.done_on || ''));
  const overdue = open.filter((c) => c.due_date && c.due_date < t).length;
  const notes = mine.filter((c) => c.kind === 'info').sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
  const { upcoming, past } = splitEvents(mine.filter((c) => c.kind === 'event'));
  const next = upcoming[0] && eventSpan(upcoming[0]);
  const r = remaining(p.end_date);
  const span = projectSpan(p);
  const patch = async (part) => { try { await api.patch(`/api/projects/${p.id}`, part); await reload(); } catch (e) { toast({ text: e.message }); } };

  const add = (type, extra) => openNew(type, { project_id: p.id, ...(extra || {}) });

  return (
    <div className="pd">
      <button type="button" className="link pd-back" onClick={() => setView('projekte')}><Icon n="chevL" size={16} />Alle Projekte</button>

      <section className="card pd-head">
        <div className="row" style={{ gap: 14, flexWrap: 'nowrap', alignItems: 'center', minWidth: 0 }}>
          <ProjectIconButton p={p} tone={tone} onChange={patch} size={52} />
          <div style={{ minWidth: 0, flex: 1 }}>
            {rename ? (
              <input className="ghost pd-name" aria-label="Name des Projekts" defaultValue={p.name} maxLength={80} autoFocus
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = p.name; e.currentTarget.blur(); } }}
                onBlur={(e) => { const v = e.target.value.trim(); setRename(false); if (v && v !== p.name) patch({ name: v }); }} />
            ) : (
              <h2 className="pd-name pd-title">{p.name}<button type="button" className="pd-edit" aria-label="Projekt umbenennen" title="Umbenennen" onClick={() => setRename(true)}><Icon n="edit" size={16} /></button></h2>
            )}
            <div className="row" style={{ gap: 8, marginTop: 4 }}>
              {r ? <Chip c={r.warn ? WARN : TEAL}><Icon n="calendar" size={14} />{r.text}</Chip> : <Chip c={GREY}><Icon n="repeat" size={14} />Läuft dauerhaft</Chip>}
              {(p.start_date || p.end_date) && <span className="muted small">{periodText(p)}</span>}
              {p.archived && <Chip c={GREY}><Icon n="archive" size={14} />Archiviert</Chip>}
              <SnoozeButton value={p.start_date} presets={PRESETS.start} label="Beginn" icon="flag" removeLabel="Beginn entfernen" onPick={(d) => patch({ start_date: d })} />
              <SnoozeButton value={p.end_date} presets={PRESETS.end} label="Ende" icon="calendar" removeLabel="Ende entfernen" onPick={(d) => patch({ end_date: d })} />
            </div>
          </div>
        </div>
        <div className="pd-add" role="group" aria-label="Zum Projekt hinzufügen">
          <button type="button" className="ib go txt" onClick={() => add('task')}><Icon n="tasks" size={18} />Aufgabe</button>
          <button type="button" className="ib txt" onClick={() => add('info')}><Icon n="folder" size={18} />Notiz</button>
          <button type="button" className="ib txt" onClick={() => add('event')}><Icon n="calendar" size={18} />Termin</button>
        </div>
      </section>

      <div className="pd-stats" role="group" aria-label="Überblick">
        <div className="pd-stat"><b>{open.length}</b><span>Offen</span></div>
        <div className={`pd-stat ${overdue ? 'warn' : ''}`}><b>{overdue}</b><span>Überfällig</span></div>
        <div className="pd-stat"><b>{notes.length}</b><span>Notizen</span></div>
        <div className="pd-stat"><b className="sm">{next ? <><span className="d-full">{fmt(next.start).replace(',', '')}</span><span className="d-short" title={fmt(next.start)}>{shortDate(next.start)}</span></> : '–'}</b><span>Nächster Termin</span></div>
      </div>

      <section className="pd-cal" aria-label="Kalender des Projekts">
        <SectionTitle>Kalender</SectionTitle>
        <Calendar projectId={p.id} />
      </section>

      <div className="pd-cols">
        <section className="col pd-tasks" style={{ gap: 10 }} aria-label="Aufgaben">
          <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
            <SectionTitle>Aufgaben · {open.length}</SectionTitle>
            {done.length > 0 && <button type="button" className="link" onClick={() => setShowDone(!showDone)}>{showDone ? 'Erledigte ausblenden' : `Erledigte anzeigen · ${done.length}`}</button>}
          </div>
          {open.length === 0 && (
            <div className="card pd-empty"><span>Keine offenen Aufgaben in diesem Projekt.</span><button type="button" className="link" onClick={() => add('task')}>Aufgabe hinzufügen</button></div>
          )}
          {open.map((c) => <Entry key={c.id} c={c} hideProject />)}
          {showDone && done.map((c) => <Entry key={c.id} c={c} plain hideProject />)}
        </section>

        <div className="col pd-side" style={{ gap: 22 }}>
          <section className="col" style={{ gap: 10 }} aria-label="Notizen">
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <SectionTitle>Notizen · {notes.length}</SectionTitle>
              <button type="button" className="link" onClick={() => add('info')}>Notiz hinzufügen</button>
            </div>
            {notes.length === 0 && <div className="card pd-empty"><span>Hier legst du Kontaktdaten, Absprachen und Dokumente zu diesem Projekt ab. Sie stehen auch unter Infos.</span><button type="button" className="link" onClick={() => add('info')}>Erste Notiz anlegen</button></div>}
            {notes.map((n) => {
              const hide = discreet && n.confidential;
              return (
                <button key={n.id} type="button" className="pnote" onClick={() => openCard(n.id)}>
                  <span className="pnote-t">{n.confidential && <Icon n="lock" size={14} />}{hide ? HIDDEN_TITLE : n.title}</span>
                  {!hide && n.note && <span className="pnote-b">{notePlain(n.note)}</span>}
                  <span className="pnote-m muted small">{n.attachment_count > 0 && <><Icon n="paperclip" size={13} />{fileLabel(n.attachment_count)} · </>}{ago(n.updated_at)}</span>
                </button>
              );
            })}
          </section>

          <section className="col" style={{ gap: 10 }} aria-label="Termine">
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <SectionTitle>Termine · {upcoming.length}</SectionTitle>
              <button type="button" className="link" onClick={() => add('event')}>Termin hinzufügen</button>
            </div>
            {span && (
              <div className="pev pev-proj" aria-label="Zeitraum des Projekts">
                <span className="pev-d"><small>{dayBlock(span.start)[0]}</small><b>{dayBlock(span.start)[1]}</b></span>
                <span className="pev-t"><b>Zeitraum des Projekts</b><span className="muted small">{periodText(p)}</span></span>
              </div>
            )}
            {upcoming.length === 0 && <div className="card pd-empty"><span>Keine kommenden Termine.</span></div>}
            {upcoming.map((c) => <EventRow key={c.id} c={c} onOpen={() => openCard(c.id)} />)}
            {past.length > 0 && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setShowPast(!showPast)}>{showPast ? 'Vergangene ausblenden' : `Vergangene anzeigen · ${past.length}`}</button>}
            {showPast && past.map((c) => <EventRow key={c.id} c={c} past onOpen={() => openCard(c.id)} />)}
          </section>
        </div>
      </div>
    </div>
  );
}

function EventRow({ c, past = false, onOpen }) {
  const s = eventSpan(c);
  const [mon, day] = dayBlock(s.start);
  const range = s.end > s.start ? `${fmt(s.start)} bis ${fmt(s.end)}` : fmt(s.start);
  return (
    <button type="button" className={`pev ${past ? 'past' : ''}`} onClick={onOpen}>
      <span className="pev-d"><small>{mon}</small><b>{day}</b></span>
      <span className="pev-t"><b>{c.title}</b><span className="muted small">{range}</span></span>
    </button>
  );
}
