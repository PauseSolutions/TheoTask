import { useEffect, useState } from 'react';
import { api } from './api.js';
import { clean } from './richtext.js';
import { Icon } from './icons.jsx';
import { fmtSize } from './util.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Lesbare Vorschau einer .eml-Datei: Absender, Empfänger, Datum, Text mit Tabellen, Namen der Anhänge.
export default function EmlPreview({ id }) {
  const [m, setM] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { setM(null); setErr(''); api.get(`/api/attachments/${id}/eml`).then(setM).catch((e) => setErr(e.message)); }, [id]);
  if (err) return <p className="muted" style={{ fontSize: 14 }}>{err} Lade die Datei herunter.</p>;
  if (!m) return <p className="muted" style={{ fontSize: 14 }}>Lade E-Mail …</p>;
  const html = m.html ? clean(m.html) : esc(m.text).replace(/\n/g, '<br>');
  const row = (k, v) => v && v.length ? <div className="eml-row"><span>{k}</span><span>{[].concat(v).join(', ')}</span></div> : null;
  return (
    <div className="eml">
      <div className="eml-head">
        <div className="eml-subj">{m.subject || '(ohne Betreff)'}</div>
        {row('Von', m.from)}{row('An', m.to)}{row('Kopie', m.cc)}
        {m.date && row('Datum', new Date(m.date).toLocaleString('de-DE', { dateStyle: 'full', timeStyle: 'short' }))}
      </div>
      <div className="rt eml-body" dangerouslySetInnerHTML={{ __html: html }} />
      {m.attachments.length > 0 && (
        <div className="eml-att">{m.attachments.map((a, i) => <span key={i} className="chip" style={{ background: '#ECEBE6', color: '#3D434B' }}><Icon n="paperclip" size={14} />{a.filename} · {fmtSize(a.size)}</span>)}</div>
      )}
    </div>
  );
}
