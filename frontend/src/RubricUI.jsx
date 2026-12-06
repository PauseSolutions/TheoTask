import { useApp, Tabs } from './ctx.jsx';
import { Icon } from './icons.jsx';
import { PALETTE } from './util.js';

// Rubriken sind überall dieselben (Aufgaben, Ältestenbesprechung, Themen, Infos, Projekte). Gepflegt werden sie in den Einstellungen.

// Eine Rubrik für einen Eintrag wählen: nochmal antippen löst die Wahl
export function RubricPick({ value, onChange, onManage }) {
  const { rubrics } = useApp();
  return (
    <>
      {rubrics.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Noch keine Rubriken. Lege sie in den Einstellungen an.</p>}
      {rubrics.length > 0 && (
        <div className="row" style={{ gap: 6 }}>
          <Tabs items={rubrics.map((r) => ({ key: r.id, label: r.name, on: value === r.id, onClick: () => onChange(value === r.id ? null : r.id) }))} />
        </div>
      )}
      {onManage && <div style={{ marginTop: 6 }}><button type="button" className="link" onClick={onManage}>Rubriken pflegen</button></div>}
    </>
  );
}

// Filterzeile oben auf einer Seite: Alle, jede Rubrik mit Anzahl, Ohne Rubrik. Zeigt sich nur, wenn es Rubriken gibt.
// items: die Einträge der Seite (Karten oder Projekte) mit rubric_id
export function RubricFilter({ value, onChange, items }) {
  const { rubrics } = useApp();
  if (!rubrics.length) return null;
  const without = items.filter((c) => !c.rubric_id).length;
  return (
    <div className="row" style={{ gap: 8 }}>
      <span className="muted small" style={{ fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}>Rubrik</span>
      <Tabs items={[
        { key: 'all', label: 'Alle', on: value === 'all', count: items.length, onClick: () => onChange('all') },
        ...rubrics.map((r) => ({ key: r.id, label: r.name, on: value === r.id, count: items.filter((c) => c.rubric_id === r.id).length, onClick: () => onChange(value === r.id ? 'all' : r.id) })),
        ...(without > 0 ? [{ key: 'none', label: 'Ohne Rubrik', on: value === 'none', count: without, onClick: () => onChange(value === 'none' ? 'all' : 'none') }] : []),
      ]} />
    </div>
  );
}

export const inRubric = (c, sel) => sel === 'all' || (sel === 'none' ? !c.rubric_id : c.rubric_id === sel);

// Kleine Marke mit Symbol und Name der Rubrik (für Listen)
export function RubricChip({ id }) {
  const { rubrics } = useApp();
  const r = rubrics.find((x) => x.id === id);
  if (!r) return null;
  const t = PALETTE[r.tone] || PALETTE[5];
  return <span className="chip" style={{ background: t[0], color: t[1] }}><Icon n={r.icon} size={13} />{r.name}</span>;
}
