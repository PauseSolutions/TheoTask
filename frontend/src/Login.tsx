import { useState, type FormEvent } from 'react';
import { api } from './api.ts';
import { Logo, BrandName } from './ctx.tsx';
import { errMsg } from './util.ts';

export default function Login({ hasUsers, congregation, onDone }: { hasUsers: boolean; congregation: string; onDone: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post('/api/auth/login', { username, password });
      setPassword('');
      onDone();
    } catch (er) {
      setError(errMsg(er));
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
            <div><BrandName name={congregation} size={26} /></div>
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>Cockpit</div>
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
