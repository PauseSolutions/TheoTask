import { useState, type FormEvent } from 'react';
import { api } from '../api.ts';
import { useApp } from '../ctx.tsx';
import { errMsg } from '../util.ts';
import WhoAmI from '../WhoAmI.tsx';

export default function Account() {
  const { user, logout } = useApp();
  const [oldPw, setOld] = useState('');
  const [newPw, setNew] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await api.post('/api/auth/password', { old: oldPw, new: newPw });
      setOld(''); setNew('');
      setMsg('Passwort geändert. Alle anderen Sitzungen wurden beendet.');
    } catch (er) { setErr(errMsg(er)); }
  }
  return (
    <div className="col" style={{ gap: 20, maxWidth: 480 }}>
    <WhoAmI />
    <form className="card col" style={{ padding: 24, gap: 16, maxWidth: 480 }} onSubmit={submit}>
      <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Passwort ändern</h2><p className="muted small" style={{ marginTop: 2 }}>Angemeldet als {user.username}. Mindestens 12 Zeichen, am besten ein langer Satz.</p></div>
      <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>Altes Passwort<input className="inp" type="password" autoComplete="current-password" value={oldPw} onChange={(e) => setOld(e.target.value)} /></label>
      <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>Neues Passwort<input className="inp" type="password" autoComplete="new-password" value={newPw} onChange={(e) => setNew(e.target.value)} /></label>
      {err && <div className="err" role="alert">{err}</div>}
      {msg && <div className="banner">{msg}</div>}
      <div className="row" style={{ gap: 10 }}>
        <button className="btn pri" type="submit" disabled={!oldPw || newPw.length < 12}>Passwort ändern</button>
        <button type="button" className="btn" onClick={logout}>Abmelden</button>
      </div>
    </form>
    </div>
  );
}
