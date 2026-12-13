import type { CardDetail } from '../../../shared/types.ts';
import { useState } from 'react';
import { api } from '../api.ts';
import { Icon, IconButton } from '../icons.tsx';
import { Label } from '../CardFields.tsx';
import { stamp } from '../util.ts';

// Kommentare (bei Aufgaben steht alles im Verlauf)
export function Comments({ c, id, run }: { c: CardDetail; id: number; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [comment, setComment] = useState('');
  return (
  <div>
    <Label icon="edit">Kommentare</Label>
    <form className="row" style={{ gap: 10, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); const t = comment.trim(); if (t) run(async () => { await api.post(`/api/cards/${id}/comments`, { text: t }); setComment(''); }); }}>
      <input className="inp" aria-label="Kommentar" placeholder="Kommentar schreiben …" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={5000} />
      <button className="ib go" type="submit" aria-label="Kommentar senden" title="Senden (Enter)" style={{ width: 48, height: 48 }}><Icon n="arrowRight" size={20} /></button>
    </form>
    {c.kind !== 'task' && c.comments.filter((x) => x.kind === 'comment').map((x) => (
      <div key={x.id} style={{ display: 'flex', gap: 14, padding: '10px 0', borderTop: '1px solid #EEECE6', marginTop: 10, alignItems: 'flex-start' }}>
        <span className="muted small" style={{ flex: '0 0 64px', fontWeight: 600 }}>{stamp(x.created_at)}</span>
        <span style={{ fontSize: 15, lineHeight: 1.45, flex: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.text}</span>
        <IconButton icon="trash" label="Kommentar löschen" tone="flat" onClick={() => run(() => api.del(`/api/comments/${x.id}`))} size={18} />
      </div>
    ))}
  </div>
  );
}

// Verlauf einer Aufgabe: Änderungen und Kommentare
export function History({ c, run }: { c: CardDetail; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  return (
    <div>
      <Label icon="clock">Verlauf</Label>
      {c.comments.map((x) => (
        <div key={x.id} style={{ display: 'flex', gap: 14, padding: '8px 0', borderTop: '1px solid #EEECE6', alignItems: 'flex-start' }}>
          <span className="muted small" style={{ flex: '0 0 64px', fontWeight: 600 }}>{stamp(x.created_at)}</span>
          {x.kind === 'comment' && <span style={{ flex: 'none', color: '#0B5258', marginTop: 1 }} title="Kommentar"><Icon n="chat" size={16} /></span>}
          <span style={{ fontSize: 15, lineHeight: 1.4, flex: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontWeight: x.kind === 'comment' ? 600 : 400 }}>{x.text}</span>
          <IconButton icon="trash" label={x.kind === 'comment' ? 'Kommentar löschen' : 'Eintrag löschen'} tone="flat" onClick={() => run(() => api.del(`/api/comments/${x.id}`))} size={18} />
        </div>
      ))}
    </div>
  );
}

