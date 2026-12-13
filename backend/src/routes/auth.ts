import type { Express } from 'express';
import { q, getCongregation } from '../db.ts';
import { COOKIE, MIN_PASSWORD, parseCookies, hashPassword, verifyPassword, createSession, destroySession, destroyOtherSessions, userFromToken, setSessionCookie, clearSessionCookie, lockedFor, recordFail, recordSuccess } from '../auth.ts';
import { wrap, bad } from '../http.ts';

export function publicAuthRoutes(app: Express): void {
  // ---------- Anmeldung
  app.get('/api/auth/status', wrap(async (req, res) => {
    const [{ n }] = await q('SELECT count(*)::int AS n FROM users');
    const token = parseCookies(req.headers.cookie)[COOKIE];
    const user = await userFromToken(token);
    res.json({ hasUsers: n > 0, user, congregation: await getCongregation() });
  }));

  app.post('/api/auth/login', wrap(async (req, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase().slice(0, 60);
    const password = String(req.body?.password || '').slice(0, 500);
    const keys = [`ip:${req.ip}`, `user:${username}`];
    const wait = lockedFor(keys);
    if (wait > 0) {
      res.setHeader('Retry-After', Math.ceil(wait / 1000));
      return res.status(429).json({ error: `Zu viele Versuche. Bitte in ${Math.ceil(wait / 60000)} Min. erneut versuchen.` });
    }
    const [u] = await q('SELECT id, username, password_hash FROM users WHERE username=$1', [username]);
    const ok = await verifyPassword(password, u?.password_hash);
    if (!u || !ok) {
      recordFail(keys);
      return res.status(401).json({ error: 'Benutzername oder Passwort falsch.' });
    }
    recordSuccess(keys);
    const token = await createSession(u.id, req.ip);
    await q('UPDATE users SET last_login=now() WHERE id=$1', [u.id]);
    setSessionCookie(res, token);
    res.json({ user: { id: u.id, username: u.username } });
  }));

  app.post('/api/auth/logout', wrap(async (req, res) => {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    if (token) await destroySession(token);
    clearSessionCookie(res);
    res.json({ ok: true });
  }));
}

// Ab hier nur mit gültiger Sitzung
export function sessionGuard(app: Express): void {
  // ---------- ab hier nur mit gültiger Sitzung
  app.use('/api', wrap(async (req, res, next) => {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    const user = await userFromToken(token);
    if (!user) return res.status(401).json({ error: 'Nicht angemeldet.' });
    req.user = user;
    req.token = token;
    next();
  }));

  app.post('/api/auth/password', wrap(async (req, res) => {
    const oldPw = String(req.body?.old || '');
    const newPw = String(req.body?.new || '');
    if (newPw.length < MIN_PASSWORD || newPw.length > 500) return bad(res, `Neues Passwort: mindestens ${MIN_PASSWORD} Zeichen.`);
    const [u] = await q('SELECT password_hash FROM users WHERE id=$1', [req.user.id]);
    if (!(await verifyPassword(oldPw, u.password_hash))) return res.status(403).json({ error: 'Altes Passwort falsch.' });
    await q('UPDATE users SET password_hash=$2 WHERE id=$1', [req.user.id, await hashPassword(newPw)]);
    await destroyOtherSessions(req.user.id, req.token);
    res.json({ ok: true });
  }));
}
