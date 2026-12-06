import { useState } from 'react';
import { api } from './api.js';
import { useApp } from './ctx.jsx';
import { Icon, IconButton } from './icons.jsx';
import { addDays, today } from './util.js';

const fill = (s, v) => s.split('{name}').join(v.name).split('{aufgabe}').join(v.aufgabe).split('{ich}').join(v.ich);

// Nachfrage bei den Beteiligten einer Aufgabe: Text aus der Vorlage, pro Person, per WhatsApp, E-Mail oder zum Kopieren.
export default function FollowUp({ card, onClose }) {
  const { people, me, followup, reload, toast } = useApp();
  const others = card.person_ids.map((id) => people.find((p) => p.id === id)).filter((p) => p && p.id !== me?.id);
  const targets = others.length ? others : [{ id: 0, name: '' }];
  const ich = me?.name || '';
  const [texts, setTexts] = useState(() => Object.fromEntries(targets.map((p) => [p.id, fill(followup.msg, { name: p.name, aufgabe: card.title, ich }).replace(/^Hallo ,/, 'Hallo,').replace(/\n+$/, '')])));
  const [copied, setCopied] = useState(null);
  const subject = fill(followup.subject, { name: '', aufgabe: card.title, ich });

  const copy = async (id) => { try { await navigator.clipboard.writeText(texts[id]); setCopied(id); setTimeout(() => setCopied(null), 1800); } catch { /* Text ist markierbar */ } };
  async function markAsked() {
    await api.patch(`/api/cards/${card.id}`, { status: 'gefragt', due_date: addDays(today(), 7) });
    await reload(); onClose();
    toast({ text: 'Als nachgefragt vermerkt, Wiedervorlage in 7 Tagen' });
  }

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="dialog" role="dialog" aria-label="Nachfragen" style={{ maxWidth: 640 }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', marginBottom: 6 }}>
          <div><h2 style={{ fontSize: 20, fontWeight: 700 }}>Nachfragen</h2><p className="muted" style={{ fontSize: 14, marginTop: 2 }}>{card.title}</p></div>
          <IconButton icon="x" label="Schließen (Esc)" tone="flat" onClick={onClose} />
        </div>
        {others.length === 0 && <p className="muted small" style={{ margin: '8px 0' }}>Bei dieser Aufgabe ist niemand außer dir eingetragen. Der Text ist ohne Namen.</p>}
        {targets.map((p) => (
          <div key={p.id} className="col" style={{ gap: 8, padding: '14px 0', borderTop: '1px solid #EEECE6' }}>
            {p.name && <strong style={{ fontSize: 15 }}>{p.name}</strong>}
            <textarea className="ta" style={{ minHeight: 150 }} aria-label={`Nachricht${p.name ? ` an ${p.name}` : ''}`} value={texts[p.id]} onChange={(e) => setTexts({ ...texts, [p.id]: e.target.value })} />
            <div className="row" style={{ gap: 8 }}>
              <a className="ib go txt" style={{ minHeight: 44, padding: '0 16px' }} href={`https://wa.me/?text=${encodeURIComponent(texts[p.id])}`} target="_blank" rel="noopener noreferrer"><Icon n="chat" size={18} />WhatsApp</a>
              <a className="ib txt" style={{ minHeight: 44, padding: '0 16px' }} href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(texts[p.id])}`}><Icon n="mail" size={18} />E-Mail</a>
              <button type="button" className="ib txt" style={{ minHeight: 44, padding: '0 16px' }} onClick={() => copy(p.id)}><Icon n={copied === p.id ? 'check' : 'link'} size={18} />{copied === p.id ? 'Kopiert' : 'Kopieren'}</button>
            </div>
          </div>
        ))}
        <div className="row" style={{ gap: 10, borderTop: '1px solid #EEECE6', paddingTop: 14 }}>
          <button type="button" className="btn pri" onClick={markAsked}>Als nachgefragt vermerken</button>
          <span className="muted small">Setzt den Stand auf „Nachgefragt“ und die Wiedervorlage auf in 7 Tagen.</span>
        </div>
      </div>
    </div>
  );
}
