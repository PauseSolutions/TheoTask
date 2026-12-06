import { useApp, Chip } from './ctx.jsx';
import { Icon } from './icons.jsx';
import { TEAL } from './util.js';

// "Das bin ich": ordnet den Zugang einer Person aus der Liste zu. Danach zeigt Aufgaben standardmäßig die eigenen.
export default function WhoAmI({ compact = false }) {
  const { people, me, setMe, user, setView } = useApp();
  const list = people.filter((p) => !p.archived);
  const name = user.username.replace(/^./, (c) => c.toUpperCase());
  if (compact && me) {
    return (
      <span className="muted small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <Icon n="user" size={14} />Du bist <strong style={{ color: '#1C1F23' }}>{me.name}</strong>
        <button type="button" className="link" style={{ minHeight: 32 }} onClick={() => setView('vorlage')}>Falsch? Ändern</button>
      </span>
    );
  }
  return (
    <section className="card col" style={{ padding: '14px 18px', gap: 10, borderColor: me ? '#E3E1DA' : '#0E6B73' }}>
      <div className="row" style={{ gap: 8 }}>
        <Icon n="user" size={18} />
        <strong style={{ fontSize: 15 }}>{me ? `Du bist ${me.name}` : `Angemeldet als ${name}. Wer bist du in der Liste?`}</strong>
      </div>
      {list.length === 0
        ? <p className="muted small">Lege unter „Personen“ zuerst dich selbst an. Danach kannst du dich hier auswählen.</p>
        : (
          <div className="row" style={{ gap: 6 }}>
            {list.map((p) => (
              <button key={p.id} type="button" className={`tab ${me?.id === p.id ? 'tabon' : ''}`} aria-pressed={me?.id === p.id} onClick={() => setMe(me?.id === p.id ? null : p.id)}>{p.name}</button>
            ))}
          </div>
        )}
      {!me && list.length > 0 && <p className="muted small" style={{ lineHeight: 1.5 }}>Mit einem Tipp. Aufgaben zeigt dir dann zuerst nur deine eigenen, neue Aufgaben gehören automatisch dir.</p>}
      {me && <Chip c={TEAL} style={{ alignSelf: 'flex-start' }}>Falsch? Tippe einfach den richtigen Namen an. Den eigenen Namen noch einmal antippen löst die Zuordnung.</Chip>}
    </section>
  );
}
