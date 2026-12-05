import { useState } from 'react';
import { api } from './api.js';
import { useApp, PersonPicker, Tabs } from './ctx.jsx';
import { addDays, today } from './util.js';

const TYPES = [['task', 'Aufgabe'], ['ann', 'Bekanntmachung'], ['agenda', 'Punkt für Ältestenbesprechung'], ['article', 'Artikel'], ['info', 'Info']];
const VIEW_FOR = { task: 'aufgaben', ann: 'ann', agenda: 'agenda', article: 'themen', info: 'infos' };
const WHENS = [['Kein Datum', null], ['Morgen', 1], ['In 1 Woche', 7], ['In 2 Wochen', 14]];

export default function NewModal({ initial, onClose }) {
  const { projects, reload, setView, openCard } = useApp();
  const [type, setType] = useState(initial);
  const [text, setText] = useState('');
  const [who, setWho] = useState([]);
  const [when, setWhen] = useState(null);
  const [project, setProject] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const label = { article: 'Link oder Titel', info: 'Name der Info', ann: 'Was muss angesagt werden?', agenda: 'Was soll besprochen werden?', task: 'Was soll erledigt werden?' }[type];

  async function save() {
    const t = text.trim();
    if (!t) return;
    setBusy(true); setErr('');
    try {
      const body = { kind: type, title: t, person_ids: type === 'info' ? [] : who };
      if (type === 'task') { body.project_id = project; if (when !== null) body.due_date = addDays(today(), when); }
      if (type === 'ann' && when !== null) body.announce_date = addDays(today(), when);
      if (type === 'article' && /^https?:\/\//.test(t)) body.url = t;
      const card = await api.post('/api/cards', body);
      await reload();
      setView(VIEW_FOR[type]);
      onClose();
      openCard(card.id);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  const activeProjects = projects.filter((p) => !p.archived);
  return (
    <div className="overlay" style={{ zIndex: 30 }}>
      <form className="dialog sm col" style={{ gap: 18, marginTop: 40 }} role="dialog" aria-label="Neu erfassen" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 20, fontWeight: 700 }}>Neu erfassen</h2><button type="button" className="btn" onClick={onClose}>Abbrechen</button></div>
        <div className="row" style={{ gap: 6 }}><Tabs items={TYPES.map(([k, l]) => ({ key: k, label: l, on: type === k, onClick: () => setType(k) }))} /></div>
        <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>
          {label}
          <input className="inp" autoFocus placeholder={type === 'article' ? 'wol.jw.org/…' : 'Kurz und knapp, Details später'} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
        </label>
        {type === 'task' && activeProjects.length > 0 && (
          <div><div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Projekt</div>
            <div className="row" style={{ gap: 6 }}><Tabs items={activeProjects.map((p) => ({ key: p.id, label: p.name, on: project === p.id, onClick: () => setProject(project === p.id ? null : p.id) }))} /></div></div>
        )}
        {type !== 'info' && (
          <div><div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Beteiligte</div><PersonPicker value={who} onChange={setWho} /></div>
        )}
        {(type === 'task' || type === 'ann') && (
          <div><div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{type === 'ann' ? 'Ansage am' : 'Wiedervorlage'}</div>
            <div className="row" style={{ gap: 6 }}><Tabs items={WHENS.map(([l, n]) => ({ key: l, label: l, on: when === n, onClick: () => setWhen(n) }))} /></div></div>
        )}
        {err && <div className="err" role="alert">{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn pri" type="submit" disabled={busy || !text.trim()}>Speichern</button></div>
      </form>
    </div>
  );
}
