import { useEffect, useRef, useState } from 'react';
import { useApp, Chip, Who, FilesChip, Tabs, SectionTitle, Empty } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { SnoozeButton, PRESETS } from '../dates.jsx';
import { parseQuick } from '../quick.js';
import { api } from '../api.js';
import WhoAmI from '../WhoAmI.jsx';
import { STATUS, WARN, GREY, BLUE, TEAL, diff, dayLabel, fmt, remaining } from '../util.js';

export default function Tasks() {
  const { cards, people, projects, openCard, openNew, openFollowUp, actions, taskFilter, setTaskFilter, me, user } = useApp();
  // Standard: nur die eigenen Aufgaben. Die Wahl wird pro Zugang im Browser gemerkt.
  const key = `theotask.taskPerson.${user.id}`;
  const [picked, setPicked] = useState(() => localStorage.getItem(key));
  const stored = picked === 'all' ? null : picked !== null && people.some((p) => p.id === Number(picked) && !p.archived) ? Number(picked) : undefined;
  const person = stored !== undefined ? stored : (me?.id ?? null);
  const setPerson = (v) => { const s = v === null ? 'all' : String(v); setPicked(s); try { localStorage.setItem(key, s); } catch { /* egal */ } };
  const [project, setProject] = useState(taskFilter?.project ?? null);
  // "Ohne Termin" zeigt alle Aufgaben ohne Wiedervorlage (die Inbox). Auch das wird gemerkt.
  const dkey = `theotask.taskNoDate.${user.id}`;
  const [noDate, setNoDateS] = useState(() => localStorage.getItem(dkey) === '1');
  const setNoDate = (v) => { setNoDateS(v); try { localStorage.setItem(dkey, v ? '1' : '0'); } catch { /* egal */ } };
  const { reload, toast } = useApp();
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const inRef = useRef(null);
  async function add(e) {
    e.preventDefault();
    const p = parseQuick(text, people, projects);
    if (!p.title || adding) return;
    setAdding(true);
    try {
      const body = { kind: 'task', title: p.title, person_ids: p.personIds.length ? p.personIds : (me ? [me.id] : []) };
      if (p.projectId) body.project_id = p.projectId;
      if (p.date) body.due_date = p.date;
      await api.post('/api/cards', body);
      await reload(); setText('');
      if (p.date) toast({ text: `Mit Termin ${fmt(p.date)} angelegt` });
    } catch (er) { toast({ text: er.message }); } finally { setAdding(false); inRef.current?.focus(); }
  }
  useEffect(() => { if (taskFilter) setTaskFilter(null); }, [taskFilter, setTaskFilter]);
  const [exp, setExp] = useState(false);
  const [expPerson, setExpPerson] = useState(null);
  const [split, setSplit] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const all = cards.filter((c) => c.kind === 'task' && !c.archived);
  // "Meine" enthält auch Aufgaben, die noch niemandem gehören, damit nichts unsichtbar wird
  const inPerson = (c) => !person || c.person_ids.includes(person) || (person === me?.id && c.person_ids.length === 0);
  const doneAll = cards.filter((c) => c.kind === 'task' && c.archived);
  const doneList = doneAll
    .filter((c) => inPerson(c) && (!project || c.project_id === project))
    .sort((a, b) => (b.done_on || '').localeCompare(a.done_on || '') || b.id - a.id);
  const activePeople = people.filter((p) => !p.archived);
  const activeProjects = projects.filter((p) => !p.archived);
  const filtered = all.filter((c) => inPerson(c) && (!project || c.project_id === project) && (!noDate || !c.due_date));
  const undated = all.filter((c) => !c.due_date && inPerson(c) && (!project || c.project_id === project)).length;
  const sorted = [...filtered].sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const groups = [
    ['Überfällig und heute', sorted.filter((c) => c.due_date && diff(c.due_date) <= 0)],
    ['Diese Woche', sorted.filter((c) => c.due_date && diff(c.due_date) > 0 && diff(c.due_date) <= 7)],
    ['Später', sorted.filter((c) => c.due_date && diff(c.due_date) > 7)],
    ['Ohne Wiedervorlage', sorted.filter((c) => !c.due_date)],
  ].filter(([, l]) => l.length);
  const pName = (id) => projects.find((p) => p.id === id)?.name;


  const exportList = all.filter((c) => !expPerson || c.person_ids.includes(expPerson)).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const q = new URLSearchParams();
  if (expPerson) q.set('person', expPerson);
  if (split && !expPerson) q.set('split', '1');

  return (
    <>
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button className={`ib txt ${showDone ? 'on' : ''}`} aria-pressed={showDone} onClick={() => setShowDone(!showDone)}><Icon n="check" size={18} />{showDone ? 'Erledigte ausblenden' : `Erledigte anzeigen · ${doneAll.length}`}</button>
        <button className={`ib txt ${exp ? 'on' : ''}`} aria-expanded={exp} onClick={() => setExp(!exp)}><Icon n="download" size={18} />{exp ? 'Export schließen' : 'Als Excel exportieren'}</button></div>
      {exp && (
        <section className="card col" style={{ padding: '18px 20px', gap: 14, borderColor: '#0E6B73' }}>
          <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Aufgabenliste für Mitälteste</h2><p className="muted" style={{ fontSize: 14, marginTop: 2 }}>Offene Aufgaben als Excel-Datei. Wähle, für wen die Liste gedacht ist.</p></div>
          <div className="row" style={{ gap: 6 }}>
            <Tabs items={[{ key: 'all', label: 'Alle', on: !expPerson, count: all.length, onClick: () => setExpPerson(null) },
              ...activePeople.map((p) => ({ key: p.id, label: p.name, on: expPerson === p.id, count: all.filter((c) => c.person_ids.includes(p.id)).length, onClick: () => setExpPerson(p.id) }))]} />
          </div>
          {!expPerson && <label className="row" style={{ gap: 8, fontSize: 14 }}><input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} style={{ width: 20, height: 20, accentColor: '#0E6B73' }} />Zusätzlich ein Tabellenblatt je Person</label>}
          <div style={{ overflowX: 'auto', border: '1px solid #E3E1DA', borderRadius: 10 }}>
            <table className="xl"><thead><tr><th>Projekt</th><th>Aufgabe</th><th>Zuständig</th><th>Stand</th><th>Wiedervorlage</th></tr></thead>
              <tbody>{exportList.map((c, i) => (
                <tr key={c.id} style={{ background: i % 2 ? '#FAF9F6' : '#fff' }}><td>{pName(c.project_id)}</td><td style={{ fontWeight: 600 }}>{c.title}</td>
                  <td>{c.person_ids.map((id) => people.find((p) => p.id === id)?.name).filter(Boolean).join(', ')}</td><td>{STATUS[c.status][0]}</td><td>{fmt(c.due_date)}</td></tr>))}
                {exportList.length === 0 && <tr><td colSpan="5" className="muted">Keine offenen Aufgaben.</td></tr>}</tbody></table>
          </div>
          <div><a className="ib go txt" style={{ minHeight: 44 }} href={`/api/export/tasks.xlsx?${q}`}><Icon n="download" size={18} />Excel herunterladen</a></div>
        </section>
      )}

      <form className="card row" style={{ padding: 10, gap: 10, flexWrap: 'nowrap' }} onSubmit={add}>
        <input ref={inRef} className="inp" style={{ fontSize: 17, minHeight: 48, border: 0, flex: 1, minWidth: 0 }} aria-label="Neue Aufgabe schnell eintippen" maxLength={500}
          placeholder="Neue Aufgabe eintippen, Enter speichert" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="ib go" type="submit" aria-label="Aufgabe anlegen" disabled={!text.trim() || adding} style={{ minHeight: 48, minWidth: 48 }}><Icon n="plus" size={22} /></button>
      </form>
      {!me && people.some((p) => !p.archived) && <WhoAmI />}
      {me && <div><WhoAmI compact /></div>}
      {all.length === 0 && <Empty>Noch keine Aufgaben. <button className="link" onClick={() => openNew('task')}>Erste Aufgabe erfassen</button></Empty>}
      {all.length > 0 && (
        <>
          <div className="row" style={{ gap: 8 }}>
            <Tabs items={[...(me ? [{ key: 'me', label: `Meine (${me.name})`, on: person === me.id, count: all.filter((c) => c.person_ids.includes(me.id) || c.person_ids.length === 0).length, onClick: () => setPerson(me.id) }] : []),
              { key: 'all', label: 'Alle', on: !person, count: all.length, onClick: () => setPerson(null) },
              ...activePeople.filter((p) => p.id !== me?.id).map((p) => ({ key: p.id, label: p.name, on: person === p.id, count: all.filter((c) => c.person_ids.includes(p.id)).length, onClick: () => setPerson(p.id) }))]} />
            {person && person !== me?.id && (
              <button type="button" className="ib txt" style={{ minHeight: 40, padding: '0 14px', marginLeft: 'auto' }} onClick={() => openFollowUp(person)}>
                <Icon n="chat" size={18} />Nachfragen bei {people.find((p) => p.id === person)?.name}</button>
            )}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <span className="muted small" style={{ fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}>Termin</span>
            <Tabs items={[{ key: 'any', label: 'Alle', on: !noDate, count: all.filter((c) => inPerson(c) && (!project || c.project_id === project)).length, onClick: () => setNoDate(false) },
              { key: 'none', label: 'Ohne Termin', on: noDate, count: undated, onClick: () => setNoDate(true) }]} />
          </div>
          {activeProjects.length > 0 && (
            <div className="row" style={{ gap: 8 }}>
              <span className="muted small" style={{ fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase' }}>Projekt</span>
              <Tabs items={[{ key: 'all', label: 'Alle', on: !project, count: all.length, onClick: () => setProject(null) },
                ...activeProjects.map((p) => ({ key: p.id, label: p.name, on: project === p.id, count: all.filter((c) => c.project_id === p.id).length, onClick: () => setProject(p.id) }))]} />
            </div>
          )}
        </>
      )}
      {project && (() => {
        const p = projects.find((x) => x.id === project);
        const r = p && remaining(p.end_date);
        return r ? <div className="row" style={{ gap: 8 }}><Chip c={r.warn ? WARN : TEAL}>{p.name}: endet {fmt(p.end_date)}, {r.text}</Chip></div> : null;
      })()}
      {groups.map(([label, list]) => (
        <section key={label} className="col" style={{ gap: 10 }}>
          <SectionTitle>{label} · {list.length}</SectionTitle>
          {list.map((c) => {
            const st = STATUS[c.status]; const hot = c.due_date && diff(c.due_date) <= 0;
            return (
              <div key={c.id} className="card row" style={{ padding: '14px 18px', justifyContent: 'space-between' }}>
                <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                  <button className="t" onClick={() => openCard(c.id)}>{c.title}</button>
                  <div className="row" style={{ gap: 8, marginTop: 8 }}>
                    <Who ids={c.person_ids} />
                    {c.project_id && <Chip c={BLUE}>{pName(c.project_id)}</Chip>}
                    {c.person_ids.length === 0 && <Chip c={WARN}>Noch niemand zugewiesen</Chip>}
                    <button type="button" className="sbtn" style={{ background: st[1], color: st[2] }} title="Stand ändern: Offen, Nachgefragt" aria-label={`Stand: ${st[0]}. Tippen zum Ändern`} onClick={() => actions.cycleStatus(c)}>{st[0]}<Icon n="repeat" size={14} /></button>
                    <FilesChip n={c.attachment_count} />
                    {c.due_date && <Chip c={hot ? WARN : GREY}><Icon n="clock" size={14} />{dayLabel(c.due_date)}</Chip>}
                  </div>
                </div>
                <div className="acts">
                  <SnoozeButton value={c.due_date} onPick={(d) => actions.snooze(c, d)} />
                  <IconButton icon="check" tone="ok" label="Erledigt" onClick={() => actions.finish(c)} />
                </div>
                {!c.due_date && (
                  <div className="row" style={{ gap: 6, flexBasis: '100%' }} role="group" aria-label="Termin setzen">
                    <span className="muted small" style={{ fontWeight: 700, marginRight: 2 }}>Termin</span>
                    {PRESETS.follow.map(([label, get]) => (
                      <button key={label} type="button" className="tab" onClick={() => actions.snooze(c, get())}>{label}</button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
      {all.length > 0 && groups.length === 0 && <Empty>{person ? `${people.find((p) => p.id === person)?.name || 'Diese Person'} hat keine offenen Aufgaben.` : 'Keine offenen Aufgaben.'}{person && <> <button className="link" onClick={() => setPerson(null)}>Alle anzeigen</button></>}</Empty>}
      {showDone && (
        <section className="col" style={{ gap: 10 }}>
          <SectionTitle>Erledigt · {doneList.length}</SectionTitle>
          {doneList.length === 0 && <Empty>Noch nichts erledigt{person || project ? ' mit diesem Filter' : ''}.</Empty>}
          {doneList.map((c) => (
            <div key={c.id} className="card row" style={{ padding: '10px 14px 10px 18px', justifyContent: 'space-between', background: '#FAF9F6', flexWrap: 'nowrap' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <button className="t" style={{ fontSize: 15, color: '#3D434B', textDecoration: 'line-through', textDecorationColor: '#9AA0A8' }} onClick={() => openCard(c.id)}>{c.title}</button>
                <div className="row" style={{ gap: 8, marginTop: 6 }}>
                  <Who ids={c.person_ids} />
                  {c.project_id && <Chip c={BLUE}>{pName(c.project_id)}</Chip>}
                  <span className="muted small">Erledigt{c.done_on ? ` ${fmt(c.done_on)}` : ''}</span>
                </div>
              </div>
              <IconButton icon="undo" label="Wieder öffnen" onClick={() => actions.reopen(c)} />
            </div>
          ))}
        </section>
      )}
    </>
  );
}
