import { useState } from 'react';
import { api } from './api.js';
import { Logo } from './ctx.jsx';

export default function Login({ hasUsers, onDone }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post('/api/auth/login', { username, password });
      setPassword('');
      onDone();
    } catch (er) {
      setError(er.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <div className="row" style={{ gap: 14, flexWrap: 'nowrap' }}>
          <Logo size={48} />
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1 }}>Spandau-<span style={{ color: '#0E6B73' }}>Ost</span></div>
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>Ältesten-Cockpit</div>
          </div>
        </div>
        {!hasUsers ? (
          <div className="warnbox">
            Es gibt noch keinen Zugang. Lege ihn auf dem Server an:<br />
            <code>theotask-user create-user dein-name</code>
          </div>
        ) : (
          <>
            <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>
              Benutzername
              <input className="inp" autoFocus autoComplete="username" autoCapitalize="none" spellCheck="false" value={username} onChange={(e) => setUsername(e.target.value)} />
            </label>
            <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>
              Passwort
              <input className="inp" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            {error && <div className="err" role="alert">{error}</div>}
            <button className="btn pri" type="submit" disabled={busy || !username || !password}>{busy ? 'Einen Moment …' : 'Anmelden'}</button>
          </>
        )}
      </form>
    </div>
  );
}
