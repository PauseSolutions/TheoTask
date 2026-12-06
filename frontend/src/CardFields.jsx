import { useApp, PersonPicker, Tabs } from './ctx.jsx';
import { Icon } from './icons.jsx';
import { DateField, PRESETS } from './dates.jsx';
import { STATUS, PALETTE } from './util.js';

const CHANNELS = [['Ansage', 'Nur Ansage', 'Wird in der Zusammenkunft vorgelesen'], ['E-Mail und Ansage', 'E-Mail und Ansage', 'Erst per E-Mail, dann angesagt'], ['E-Mail', 'Nur E-Mail', 'Geht nur per E-Mail raus']];

export const Label = ({ icon, children }) => (
  <div className="lbl" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>{icon && <Icon n={icon} size={14} />}{children}</div>
);

// Felder rechts neben der Beschreibung. Gleich beim Anlegen und beim Öffnen.
// v = aktuelle Werte, onChange(teil) = Änderung melden.
export default function CardFields({ kind, v, onChange, onManageTags, onManageRubrics }) {
  const { projects, tags, rubrics } = useApp();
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
          <div>
            <Label icon="briefcase">Projekt</Label>
            {activeProjects.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Projekte. Das geht unter Verwaltung, Projekte.</p>}
            <div className="row" style={{ gap: 6 }}>
              <Tabs items={activeProjects.map((p) => ({ key: p.id, label: p.name, on: v.project_id === p.id, onClick: () => onChange({ project_id: v.project_id === p.id ? null : p.id }) }))} />
            </div>
          </div>
        </>
      )}

      {kind === 'ann' && (
        <>
          <div>
            <Label icon="megaphone">Wie wird es bekanntgegeben?</Label>
            <div className="chan" role="group" aria-label="Wie wird es bekanntgegeben?">
              {CHANNELS.map(([n, title, sub]) => (
                <button key={n} type="button" className={v.channel === n ? 'on' : ''} aria-pressed={v.channel === n}
                  onClick={() => onChange(n === 'Ansage' ? { channel: n, mail_by: null } : { channel: n })}>
                  <strong>{title}</strong><span>{sub}</span>
                </button>
              ))}
            </div>
          </div>
          {v.channel !== 'E-Mail' && (
            <div><Label icon="calendar">Wann wird es angesagt?</Label><DateField value={v.announce_date} onChange={(d) => onChange({ announce_date: d })} presets={PRESETS.ann} /></div>
          )}
          {v.channel !== 'Ansage' && (
            <div>
              <Label icon="mail">Wann muss die E-Mail raus?</Label>
              <DateField value={v.mail_by} onChange={(d) => onChange({ mail_by: d })} presets={PRESETS.mail} />
              <p className="muted small" style={{ marginTop: 6, lineHeight: 1.5 }}>Bis dahin sollte die E-Mail verschickt sein. Der Text dafür entsteht unter „Bekanntmachungen“ mit „E-Mail-Text erzeugen“.</p>
            </div>
          )}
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
            {rubrics.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Rubriken. Lege sie unter Infos und Dokumente an.</p>}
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
