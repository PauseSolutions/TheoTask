import { useApp } from './ctx.tsx';
import { Icon } from './icons.tsx';
import { taskPeople, today, PALETTE } from './util.ts';
import type { Card, Person } from '../../shared/types.ts';

const ROLE_ORDER: Record<string, number> = { 'Ältester': 0, DAG: 1, 'Verkündiger': 2 };

// Schalter "Ohne Termin": an = nur Aufgaben ohne Wiedervorlage, zum Abarbeiten (Termin gleich darunter setzen)
export function NoDateSwitch({ on, count, onChange }: { on: boolean; count: number; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`otsw ${on ? 'on' : ''}`} onClick={() => onChange(!on)} title="Nur Aufgaben ohne Termin zeigen, um ihnen einen Termin zu geben">
      {count > 0 && <b>{count}</b>}<span>Ohne Termin</span><i aria-hidden="true" />
    </button>
  );
}

// Personen als Schalter-Knöpfe (mehrere = UND), Projekte als Symbole. Eine Zeile, am Handy seitlich wischen.
// Kleine Blase über dem Namen = offene Aufgaben der Person. Orange heißt: davon ist etwas fällig oder überfällig.
export default function TaskFilter({ tasks, persons, onToggle, project, onProject }: { tasks: Card[]; persons: number[]; onToggle: (id: number) => void; project: number | null; onProject: (id: number | null) => void }) {
  const { people, projects, me } = useApp();
  const t = today();
  const active = people.filter((p) => !p.archived);
  const ordered = [...active].sort((a, b) => (a.id === me?.id ? -1 : b.id === me?.id ? 1 : (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || a.name.localeCompare(b.name, 'de')));
  const mine = (c: Card, p: Person) => { const ids = taskPeople(c); return ids.includes(p.id) || (p.id === me?.id && ids.length === 0); };
  const stat = (p: Person) => { const l = tasks.filter((c) => mine(c, p)); return { n: l.length, due: l.filter((c) => c.due_date && c.due_date <= t).length }; };
  const prj = projects.filter((p) => !p.archived);
  const sel = prj.find((p) => p.id === project);

  return (
    <div className="tfilter">
      <div className="tf-people" role="group" aria-label="Personen">
        {ordered.map((p) => {
          const on = persons.includes(p.id);
          const s = stat(p);
          return (
            <button key={p.id} type="button" aria-pressed={on} className={`pchip ${on ? 'on' : ''}`} onClick={() => onToggle(p.id)}
              title={s.due ? `${p.name}: ${s.n} offen, davon ${s.due} fällig oder überfällig` : `${p.name}: ${s.n} offen`}>
              {p.id === me?.id ? 'Ich' : p.name}<small className={s.due > 0 ? 'due' : ''}>{s.n}</small>
            </button>
          );
        })}
      </div>
      {prj.length > 0 && (
        <div className="tf-proj" role="group" aria-label="Projekte">
          {prj.map((p, i) => {
            const on = project === p.id;
            const tone = PALETTE[i % 5];
            const n = tasks.filter((c) => c.project_id === p.id).length;
            return (
              <button key={p.id} type="button" aria-pressed={on} aria-label={`Projekt ${p.name}, ${n} offen`} title={`${p.name} · ${n}`} className={`pjb ${on ? 'on' : ''}`}
                style={on ? { background: tone[0], color: tone[1], borderColor: tone[1] } : undefined} onClick={() => onProject(on ? null : p.id)}>
                <Icon n={p.icon || 'briefcase'} size={19} />{n > 0 && <em>{n}</em>}
              </button>
            );
          })}
          {sel && <span className="pjname">{sel.name}</span>}
        </div>
      )}
    </div>
  );
}
