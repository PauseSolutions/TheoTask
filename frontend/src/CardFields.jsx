import { useApp, PersonPicker, Tabs } from './ctx.jsx';
import { Icon } from './icons.jsx';
import { DateField, PRESETS, annPresets } from './dates.jsx';
import { STATUS, PALETTE } from './util.js';
import { clampEnd } from './calendar.js';


export const Label = ({ icon, children }) => (
  <div className="lbl" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{icon && <Icon n={icon} size={14} />}{children}</div>
);

// Felder rechts neben der Beschreibung. Gleich beim Anlegen und beim Öffnen.
// v = aktuelle Werte, onChange(teil) = Änderung melden.
export default function CardFields({ kind, v, onChange, onManageTags, onManageRubrics }) {
  const { projects, tags, rubrics, meeting_day: md } = useApp();
  const activeProjects = projects.filter((p) => !p.archived || p.id === v.project_id);

  return (
    <div className="col" style={{ minWidth: 0, gap: 22 }}>
      {kind !== 'info' && (
        <div>
          <Label icon="people">Beteiligte</Label>
          <PersonPicker value={v.person_ids} onChange={(ids) => onChange({ person_ids: ids })} />
        </div>
      )}

      {kind === 'article' && (
        <div>
          <Label icon="tag">Tags</Label>
          {tags.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Tags. Lege sie unter Themen und Artikel an.</p>}
          <div className="row" style={{ gap: 6 }}>
            <Tabs items={tags.map((t) => { const on = v.tag_ids.includes(t.id); return { key: t.id, label: t.name, on, onClick: () => onChange({ tag_ids: on ? v.tag_ids.filter((i) => i !== t.id) : [...v.tag_ids, t.id] }) }; })} />
          </div>
          {onManageTags && <div style={{ marginTop: 6 }}><button type="button" className="link" onClick={onManageTags}>Tags verwalten</button></div>}
        </div>
      )}

      {kind === 'task' && (
        <>
          <div>
            <Label icon="repeat">Stand</Label>
            <div className="seg" role="group" aria-label="Stand" style={{ flexWrap: 'wrap' }}>
              {Object.keys(STATUS).map((s) => (
                <button key={s} type="button" className={v.status === s ? 'on' : ''} aria-pressed={v.status === s} onClick={() => onChange({ status: s })}>{STATUS[s][0]}</button>
              ))}
            </div>
          </div>
          <div>
            <Label icon="clock">Wiedervorlage</Label>
            <DateField value={v.due_date} onChange={(d) => onChange({ due_date: d })} presets={PRESETS.follow} />
          </div>
        </>
      )}

      {kind === 'task' && (
        <div><button type="button" className={`ib txt ${v.confidential ? 'on' : ''}`} style={{ minHeight: 44 }} aria-pressed={!!v.confidential} onClick={() => onChange({ confidential: !v.confidential })}><Icon n="lock" size={18} />Vertraulich</button>
          <p className="muted small" style={{ marginTop: 4 }}>Mit dem Schalter „Vertrauliches verbergen“ oben zeigen Listen keinen Titel mehr, nur Person und Frist. Beim Öffnen ist alles sichtbar.</p></div>
      )}

      {kind === 'event' && (
        <>
          <div>
            <Label icon="calendar">Beginn</Label>
            <DateField value={v.event_date} presets={PRESETS.event} clearable={false}
              onChange={(d) => d && onChange({ event_date: d, ...(v.event_end && v.event_end < d ? { event_end: null } : {}) })} />
          </div>
          <div>
            <Label icon="calendar">Letzter Tag (nur bei mehreren Tagen)</Label>
            <DateField value={v.event_end} presets={[]} clearable onChange={(d) => onChange({ event_end: clampEnd(v.event_date, d) })} />
            <p className="muted small" style={{ marginTop: 6 }}>Termine sind immer ganztägig.</p>
          </div>
        </>
      )}

      {(kind === 'task' || kind === 'info' || kind === 'event') && (
        <div>
          <Label icon="briefcase">Projekt</Label>
          {activeProjects.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Projekte. Lege sie unter Projekte an.</p>}
          <div className="row" style={{ gap: 6 }}>
            <Tabs items={activeProjects.map((p) => ({ key: p.id, label: p.name, on: v.project_id === p.id, onClick: () => onChange({ project_id: v.project_id === p.id ? null : p.id }) }))} />
          </div>
        </div>
      )}

      {kind === 'ann' && (
        <>
          <div><Label icon="calendar">Wann wird es angesagt?</Label><DateField value={v.announce_date} onChange={(d) => onChange({ announce_date: d })} presets={annPresets(md)} mark={md} /></div>
        </>
      )}

      {kind === 'agenda' && (
        <div><Label icon="book">Bezug</Label>
          <input className="inp" placeholder="z. B. sfg Kap. 1 Abs. 3" value={v.ref} maxLength={500} onChange={(e) => onChange({ ref: e.target.value })} /></div>
      )}

      {kind === 'info' && (
        <>
          <div>
            <Label icon="folder">Rubrik</Label>
            {rubrics.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Rubriken. Lege sie unter Infos an.</p>}
            <div className="row" style={{ gap: 6 }}>
              <Tabs items={rubrics.map((r) => ({ key: r.id, label: r.name, on: v.rubric_id === r.id, onClick: () => onChange({ rubric_id: v.rubric_id === r.id ? null : r.id }) }))} />
            </div>
            {onManageRubrics && <div style={{ marginTop: 6 }}><button type="button" className="link" onClick={onManageRubrics}>Rubriken verwalten</button></div>}
          </div>
          <div><button type="button" className={`ib txt ${v.confidential ? 'on' : ''}`} style={{ minHeight: 44 }} aria-pressed={v.confidential} onClick={() => onChange({ confidential: !v.confidential })}><Icon n="lock" size={18} />Vertraulich</button></div>
        </>
      )}
    </div>
  );
}

export { PALETTE };
