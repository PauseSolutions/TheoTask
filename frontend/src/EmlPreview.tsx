import { useEffect, useState } from 'react';
import { api } from './api.ts';
import { clean } from './richtext.ts';
import { Icon } from './icons.tsx';
import { fmtSize, errMsg } from './util.ts';

// So liefert die Schnittstelle eine gelesene E-Mail
interface Eml { subject: string; from: string[]; to: string[]; cc: string[]; date: string | null; html: string; text: string; attachments: { filename: string; size: number }[] }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Lesbare Vorschau einer .eml-Datei: Absender, Empfänger, Datum, Text mit Tabellen, Namen der Anhänge.
export default function EmlPreview({ id }: { id: number }) {
  const [m, setM] = useState<Eml | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { setM(null); setErr(''); api.get<Eml>(`/api/attachments/${id}/eml`).then(setM).catch((e) => setErr(errMsg(e))); }, [id]);
  if (err) return <p className="muted" style={{ fontSize: 14 }}>{err} Lade die Datei herunter.</p>;
  if (!m) return <p className="muted" style={{ fontSize: 14 }}>Lade E-Mail …</p>;
  const html = m.html ? clean(m.html) : esc(m.text).replace(/\n/g, '<br>');
  const row = (k: string, v: string | string[] | null) => v && v.length ? <div className="eml-row"><span>{k}</span><span>{([] as string[]).concat(v).join(', ')}</span></div> : null;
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
