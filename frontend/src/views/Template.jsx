import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip } from '../ctx.jsx';
import { BLUE, buildMail, today, addDays, WEEKDAY_NAMES } from '../util.js';

const DEFAULT = { head: 'Liebe Geschwister,\n\nhier die Ansagen für die kommende Zeit:', item: '• {titel}, Ansage am {ansage}\n{text}', foot: 'Herzliche Grüße' };

export default function Template() {
  const { template, reload, cards, meeting_day: md } = useApp();
  const { followup } = useApp();
  const [fu, setFu] = useState(followup || { subject: '', one: '', many: '' });
  const [fuSaved, setFuSaved] = useState('');
  useEffect(() => { if (followup) setFu(followup); }, [followup]);
  const saveFu = async () => { await api.put('/api/settings/followup_template', fu); await reload(); setFuSaved('Gespeichert.'); setTimeout(() => setFuSaved(''), 2500); };
  const setDay = async (day) => { await api.put('/api/settings/meeting_day', { day }); await reload(); };
  const [t, setT] = useState(template || DEFAULT);
  const [saved, setSaved] = useState('');
  useEffect(() => { if (template) setT(template); }, [template]);

  const sample = (() => {
    const real = cards.filter((c) => c.kind === 'ann' && !c.archived).slice(0, 2);
    return real.length ? real : [
      { title: 'Beispiel einer Bekanntmachung', announce_date: addDays(today(), 7), note: 'Ein Satz mit mehr Details.' },
      { title: 'Noch ein Beispiel', announce_date: addDays(today(), 14), note: '' },
    ];
  })();
  const save = async () => { await api.put('/api/settings/email_template', t); await reload(); setSaved('Gespeichert.'); setTimeout(() => setSaved(''), 2500); };
  const field = (k, label) => (
    <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>{label}
      <textarea className="ta" style={{ minHeight: 96 }} value={t[k]} maxLength={5000} onChange={(e) => setT({ ...t, [k]: e.target.value })} />
    </label>
  );
  return (
    <>
    <section className="card col" style={{ padding: 20, gap: 12, marginBottom: 20 }}>
      <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Wann ist Zusammenkunft?</h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>Bekanntmachungen werden immer unter der Woche zur Zusammenkunft angesagt. Neue bekommen automatisch den nächsten Termin, und beim Archivieren gelten sie als an diesem Tag angesagt.</p></div>
      <div className="seg" role="group" aria-label="Tag der Zusammenkunft" style={{ flexWrap: 'wrap', alignSelf: 'flex-start' }}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" className={md === d ? 'on' : ''} aria-pressed={md === d} onClick={() => setDay(d)}>{WEEKDAY_NAMES[d]}</button>)}
      </div>
    </section>
    <section className="card col" style={{ padding: 20, gap: 12, marginBottom: 20 }}>
      <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Nachfragen bei Beteiligten</h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>Du fragst pro Person nach, wie ihre Aufgaben stehen. Hat sie nur eine, gilt die erste Vorlage, bei mehreren die zweite. Du kannst den Text vor dem Senden noch ändern.</p></div>
      <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>Betreff der E-Mail
        <input className="inp" maxLength={300} value={fu.subject} onChange={(e) => setFu({ ...fu, subject: e.target.value })} /></label>
      <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>Nachricht bei einer Aufgabe
        <textarea className="ta" style={{ minHeight: 130 }} maxLength={5000} value={fu.one} onChange={(e) => setFu({ ...fu, one: e.target.value })} /></label>
      <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>Nachricht bei mehreren Aufgaben
        <textarea className="ta" style={{ minHeight: 160 }} maxLength={5000} value={fu.many} onChange={(e) => setFu({ ...fu, many: e.target.value })} /></label>
      <div className="row" style={{ gap: 6 }}>{['{name}', '{aufgabe}', '{liste}', '{ich}'].map((p) => <Chip key={p} c={BLUE}>{p}</Chip>)}<span className="muted small">Name, die eine Aufgabe, Liste aller gewählten Aufgaben, dein Name</span></div>
      <div className="row" style={{ gap: 10 }}><button className="btn pri" onClick={saveFu} disabled={!fu.one.trim() || !fu.many.trim()}>Speichern</button>{fuSaved && <span className="banner" style={{ padding: '6px 12px' }}>{fuSaved}</span>}</div>
    </section>
    <div className="row" style={{ alignItems: 'flex-start', gap: 20 }}>
      <section className="card col" style={{ flex: '1 1 380px', minWidth: 0, padding: 20, gap: 16 }}>
        {field('head', 'Anfang der E-Mail')}
        {field('item', 'Zeile je Bekanntmachung')}
        {field('foot', 'Ende der E-Mail')}
        <div>
          <div className="muted small" style={{ fontWeight: 700, marginBottom: 8 }}>Platzhalter für die Zeile</div>
          <div className="row" style={{ gap: 6 }}>{['{titel}', '{ansage}', '{text}'].map((p) => <Chip key={p} c={BLUE}>{p}</Chip>)}</div>
          <p className="muted small" style={{ marginTop: 8, lineHeight: 1.5 }}>Leere Platzhalter fallen samt ihrer Zeile weg.</p>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <button className="btn pri" onClick={save}>Vorlage speichern</button>
          <button className="btn" onClick={() => setT(DEFAULT)}>Standardvorlage laden</button>
          <span className="muted small">{saved}</span>
        </div>
      </section>
      <section className="card" style={{ flex: '1 1 380px', minWidth: 0, padding: 20, background: '#FAF9F6' }}>
        <h2 style={{ fontSize: 17, fontWeight: 700 }}>Vorschau</h2>
        <p className="muted small" style={{ margin: '2px 0 12px' }}>Mit {sample.length} aktuellen Bekanntmachungen</p>
        <div style={{ whiteSpace: 'pre-wrap', fontSize: 15, lineHeight: 1.55 }}>{buildMail(t, sample)}</div>
      </section>
    </div>
    </>
  );
}
