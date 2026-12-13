import type { ToastItem } from '../appTypes.ts';


// Hinweis „Keine Verbindung“ und die kurze Meldung unten (mit Rückgängig)
export function OfflineBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 80, background: '#8A4200', color: '#fff', padding: '10px 16px', display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', fontSize: 15, fontWeight: 600 }}>
      <span>Keine Verbindung zum Server. Läuft er noch?</span>
      <button className="btn" style={{ minHeight: 36 }} onClick={onRetry}>Erneut versuchen</button>
    </div>
  );
}

export function Toast({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{item.text}</span>
      {item.action && <button onClick={() => { const f = item.onAction; onClose(); f?.(); }}>{item.action}</button>}
    </div>
  );
}

