import { useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type TouchEvent } from 'react';
import type { Card, CardKind } from '../../shared/types.ts';
import { api } from './api.ts';
import { useApp, Chip, Who } from './ctx.tsx';
import { Icon, IconButton } from './icons.tsx';
import { SnoozeButton, annPresets, PRESETS } from './dates.tsx';
import { notePlain } from './richtext.ts';
import { Thumb, isImage } from './files.tsx';
import { isHidden, HIDDEN_TITLE, STATUS, WARN, GREY, BLUE, TEAL, diff, dayLabel, fmt, rel, annKey, fileLabel, stepInfo, taskPeople } from './util.ts';

// Eine Art, alle Einträge zu zeigen: Aufgabe, Bekanntmachung, Agenda-Punkt (auch im Archiv und auf Heute).
// Links Symbol und Farbstreifen der Art, in der Mitte Titel, Notiz und Angaben, rechts immer dieselben Tasten:
// erst die Art-spezifische (Termin verschieben, in Aufgabe umwandeln), dann der Haken. Antippen öffnet, auf dem Handy nach rechts wischen erledigt.
interface KindStyle { icon: string; k: string; bg: string; done?: string; label: string }
export const KIND: Record<CardKind, KindStyle> = {
  task: { icon: 'tasks', k: '#0E6B73', bg: '#E1F0F1', done: 'Erledigt', label: 'Aufgabe' },
  ann: { icon: 'megaphone', k: '#1F4E9E', bg: '#E8EFFC', done: 'Angesagt', label: 'Bekanntmachung' },
  agenda: { icon: 'meeting', k: '#6A2C91', bg: '#F1E8F8', done: 'Besprochen', label: 'Agenda-Punkt' },
  article: { icon: 'book', k: '#455A12', bg: '#EAF0DA', label: 'Artikel' },
  info: { icon: 'folder', k: '#8A4200', bg: '#FFF1E0', label: 'Info' },
  event: { icon: 'calendar', k: '#A3365C', bg: '#FBE6EE', label: 'Termin' },
};

export function KindTile({ kind, size = 40 }: { kind: CardKind; size?: number }) {
  const K = KIND[kind];
  return <span className="entry-tile" aria-hidden="true" style={{ width: size, height: size, background: K.bg, color: K.k }}><Icon n={K.icon} size={Math.round(size * 0.5)} /></span>;
}

export default function Entry({ c, flat = false, footer = null, plain = false, hideProject = false }: { c: Card; flat?: boolean; footer?: ReactNode; plain?: boolean; hideProject?: boolean }) {
  const { openCard, actions, projects, meeting_day: md, reload, discreet } = useApp();
  const K = KIND[c.kind];
  const wrap = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState(0);
  const touch = useRef<{ x: number; y: number; lock: 'x' | 'y' | null } | null>(null);
  const archived = c.archived;
  const hot = !archived && ((c.kind === 'task' && c.due_date && diff(c.due_date) <= 0) || (c.kind === 'ann' && diff(annKey(c)) <= 3));
  const st = STATUS[c.status] || STATUS.offen;
  const project = c.kind === 'task' && c.project_id ? projects.find((p) => p.id === c.project_id) : null;
  const secret = isHidden(c, discreet); // Diskret-Modus: nur Person und Frist
  const note = c.note && !secret ? notePlain(c.note) : '';
  // Überfällige und heutige Aufgaben: gleich darunter auf ein neues Datum schieben, mit einem Tipp
  const overdue = c.kind === 'task' && !archived && !!c.due_date && diff(c.due_date) <= 0;
  const pushRow = overdue && !footer ? (
    <div className="entry-push" role="group" aria-label="Auf ein Datum verschieben">
      <span className="muted small" style={{ fontWeight: 700 }}>Verschieben auf</span>
      {PRESETS.follow.map(([label, get]) => <button key={label} type="button" className="tab" onClick={() => actions.snooze(c, get())}>{label}</button>)}
      <SnoozeButton value={c.due_date} onPick={(d) => actions.snooze(c, d)} icon="calendar" label="Anderes Datum wählen" />
    </div>
  ) : null;
  const steps = c.kind === 'task' && !archived ? stepInfo(c) : null; // null ohne Schritte
  const inSteps = !!steps && !steps.all;

  function finish() {
    // Ein Schritt ist erledigt. Nur beim letzten Schritt ist auch die Aufgabe fertig und der Eintrag verschwindet.
    if (steps && inSteps && steps.index < steps.total - 1) { actions.finishStep(c); return; }
    const el = wrap.current;
    if (el) { el.style.height = `${el.offsetHeight}px`; el.getBoundingClientRect(); el.classList.add('leaving'); el.style.height = '0px'; }
    setTimeout(() => (inSteps ? actions.finishStep(c) : actions.finish(c)), 220);
  }
  const open = (e: MouseEvent) => { if ((e.target as HTMLElement).closest('button,a,input,label,textarea,.popwrap')) return; openCard(c.id); };

  // Wischen (nur Touch): nach rechts erledigt den Eintrag, mit „Rückgängig“ in der Meldung
  const onTouchStart = (e: TouchEvent) => { if (archived) return; const t = e.touches[0]; if (!t) return; touch.current = { x: t.clientX, y: t.clientY, lock: null }; };
  const onTouchMove = (e: TouchEvent) => {
    const s = touch.current; const t = e.touches[0]; if (!s || !t) return;
    const dx = t.clientX - s.x; const dy = t.clientY - s.y;
    if (!s.lock && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) s.lock = Math.abs(dx) > Math.abs(dy) * 1.6 ? 'x' : 'y';
    if (s.lock === 'x') setDrag(Math.max(0, Math.min(dx, 150)));
  };
  const onTouchEnd = () => { const s = touch.current; touch.current = null; if (s?.lock === 'x' && drag > 96) { setDrag(0); finish(); } else setDrag(0); };

  return (
    <div ref={wrap} className={`entry-wrap ${flat ? 'flat' : ''}`}>
      {!archived && <div className="entry-swipe" style={{ opacity: Math.min(1, drag / 80) }} aria-hidden="true"><Icon n="check" size={22} />{inSteps ? 'Schritt erledigt' : K.done}</div>}
      <article
        className={`entry ${secret ? 'secret' : ''} ${hot ? 'hot' : ''} ${archived ? 'done' : ''} ${drag ? 'dragging' : ''} ${flat ? 'flat' : ''}`}
        style={{ '--k': hot ? '#E08A2E' : K.k, '--kbg': K.bg, transform: drag ? `translateX(${drag}px)` : undefined } as CSSProperties}
        onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openCard(c.id); }} tabIndex={0}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}
      >
        <KindTile kind={c.kind} />
        <div className="entry-body">
          <button type="button" className="t entry-title" onClick={() => openCard(c.id)}>{(secret || (c.kind === 'task' && c.confidential)) && <Icon n="lock" size={14} />}{secret ? HIDDEN_TITLE : c.title}</button>
          {steps && !secret && (
            <div className="entry-trail" aria-label="Schritte">
              {c.subtasks.map((s, i) => (
                <span key={s.id} className="entry-trail-i">
                  {i > 0 && <span className="sep" aria-hidden="true">›</span>}
                  <span className={`st ${s.done ? 'done' : i === steps.index ? 'cur' : 'wait'}`}>{s.done && <Icon n="check" size={13} />}{s.title}</span>
                </span>
              ))}
            </div>
          )}
          {note && !plain && <p className="entry-note">{note}</p>}
          <div className="entry-meta">
            {inSteps ? <Who ids={taskPeople(c)} /> : <Who ids={c.person_ids} />}
            {inSteps && !secret && <Chip c={GREY}><Icon n="list" size={13} />Schritt {steps.index + 1} von {steps.total}</Chip>}
            {steps?.all && !secret && <Chip c={TEAL}><Icon n="check" size={13} />Alle {steps.total} Schritte erledigt</Chip>}
            {c.kind === 'task' && taskPeople(c).length === 0 && !archived && <Chip c={WARN}>Noch niemand zugewiesen</Chip>}
            {project && !secret && !hideProject && <Chip c={BLUE}><Icon n="briefcase" size={13} />{project.name}</Chip>}
            {c.kind === 'task' && !archived && !secret && (
              <button type="button" className="sbtn" style={{ background: st[1], color: st[2] }} title="Stand ändern: Offen, Nachgefragt" aria-label={`Stand: ${st[0]}. Tippen zum Ändern`} onClick={() => actions.cycleStatus(c)}>{st[0]}<Icon n="repeat" size={13} /></button>
            )}
            {c.kind === 'agenda' && c.ref && <Chip c={BLUE}><Icon n="book" size={13} />{c.ref}</Chip>}
            {c.kind === 'agenda' && c.converted && <Chip c={TEAL}><Icon n="tasks" size={13} />Aufgabe angelegt</Chip>}
            {!archived && c.kind === 'task' && c.due_date && <Chip c={hot ? WARN : GREY}><Icon n="clock" size={13} />{dayLabel(c.due_date)}</Chip>}
            {!archived && c.kind === 'ann' && <Chip c={hot ? WARN : GREY}><Icon n="calendar" size={13} />{c.announce_date ? `Ansage ${fmt(c.announce_date)} · ${rel(diff(c.announce_date))}` : 'Ansage offen'}</Chip>}
            {archived && <Chip c={TEAL}><Icon n="check" size={13} />{K.done}{c.done_on ? ` ${fmt(c.done_on)}` : ''}</Chip>}
            {c.attachment_count > 0 && !secret && <Chip c={GREY}><Icon n="paperclip" size={13} />{fileLabel(c.attachment_count)}</Chip>}
          </div>
          {!secret && (c.files || []).filter(isImage).length > 0 && (
            <div className="entry-thumbs" aria-label="Bilder im Anhang">
              {(c.files || []).filter(isImage).slice(0, 4).map((f) => <Thumb key={f.id} file={f} size={44} radius={8} />)}
              {(c.files || []).filter(isImage).length > 4 && <span className="muted small" style={{ fontWeight: 700 }}>+{(c.files || []).filter(isImage).length - 4}</span>}
            </div>
          )}
        </div>
        <div className="entry-acts">
          {archived ? <IconButton icon="undo" label="Wieder öffnen" onClick={() => actions.reopen(c)} /> : (
            <>
              {c.kind === 'task' && <SnoozeButton value={c.due_date} onPick={(d) => actions.snooze(c, d)} />}
              {c.kind === 'ann' && <SnoozeButton value={c.announce_date} presets={annPresets(md)} mark={md} label="Ansage verschieben" icon="calendar" onPick={(d) => actions.setDate(c, 'announce_date', d)} />}
              {c.kind === 'agenda' && !c.converted && <IconButton icon="arrowRight" label="Als Aufgabe anlegen" onClick={async () => { await api.post(`/api/cards/${c.id}/convert`); await reload(); }} />}
              <IconButton icon="check" tone="ok" label={inSteps ? 'Schritt erledigt' : K.done ?? 'Erledigt'} onClick={finish} />
            </>
          )}
        </div>
        {(footer || pushRow) && <div className="entry-foot">{footer || pushRow}</div>}
      </article>
    </div>
  );
}
