import { useApp } from './ctx.jsx';
import { Icon } from './icons.jsx';
import { taskPeople, today, PALETTE } from './util.js';

const ROLE_ORDER = { 'Ältester': 0, DAG: 1, 'Verkündiger': 2 };

// Schalter "Ohne Termin": an = nur Aufgaben ohne Wiedervorlage, zum Abarbeiten (Termin gleich darunter setzen)
export function NoDateSwitch({ on, count, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`otsw ${on ? 'on' : ''}`} onClick={() => onChange(!on)} title="Nur Aufgaben ohne Termin zeigen, um ihnen einen Termin zu geben">
      {count > 0 && <b>{count}</b>}<span>Ohne Termin</span><i aria-hidden="true" />
    </button>
  );
}

// Personen als Schalter-Knöpfe (mehrere = UND), Projekte als Symbole. Eine Zeile, am Handy seitlich wischen.
// Zahl = offene Aufgaben der Person. Ein oranger Punkt heißt: davon ist etwas fällig oder überfällig.
export default function TaskFilter({ tasks, persons, onToggle, project, onProject }) {
  const { people, projects, me } = useApp();
  const t = today();
  const active = people.filter((p) => !p.archived);
  const ordered = [...active].sort((a, b) => (a.id === me?.id ? -1 : b.id === me?.id ? 1 : (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || a.name.localeCompare(b.name, 'de')));
  const mine = (c, p) => { const ids = taskPeople(c); return ids.includes(p.id) || (p.id === me?.id && ids.length === 0); };
  const stat = (p) => { const l = tasks.filter((c) => mine(c, p)); return { n: l.length, due: l.filter((c) => c.due_date && c.due_date <= t).length }; };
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
              <span className="pav" aria-hidden="true">{p.name[0]?.toUpperCase()}</span>
              {p.id === me?.id ? 'Ich' : p.name}<small>{s.n}</small>{s.due > 0 && <span className="pdot" aria-hidden="true" />}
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
