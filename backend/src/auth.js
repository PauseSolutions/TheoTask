import crypto from 'node:crypto';
import { q } from './db.js';

const SCRYPT = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const KEYLEN = 64;
export const COOKIE = 'theotask_session';
const SESSION_DAYS = 14;
export const MIN_PASSWORD = 12;

const scrypt = (pw, salt, keylen, opts) =>
  new Promise((res, rej) => crypto.scrypt(pw, salt, keylen, opts, (e, k) => (e ? rej(e) : res(k))));

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${key.toString('base64')}`;
}

// Gegenhash für unbekannte Benutzer, damit die Antwortzeit nichts verrät.
let dummy;
export async function verifyPassword(password, stored) {
  if (!stored) {
    dummy ||= await hashPassword('dummy-password-for-timing');
    stored = dummy;
    password += '#';
  }
  const [, N, r, p, salt, key] = stored.split('$');
  const expected = Buffer.from(key, 'base64');
  const got = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, {
    N: +N, r: +r, p: +p, maxmem: 128 * 1024 * 1024,
  });
  return crypto.timingSafeEqual(got, expected);
}

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignorieren */ }
    }
  }
  return out;
}

const secure = () => process.env.COOKIE_SECURE !== '0';
function cookieFlags(maxAge) {
  const f = ['Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAge}`];
  if (secure()) f.push('Secure');
  return f.join('; ');
}
export const setSessionCookie = (res, token) => res.setHeader('Set-Cookie', `${COOKIE}=${token}; ${cookieFlags(SESSION_DAYS * 86400)}`);
export const clearSessionCookie = (res) => res.setHeader('Set-Cookie', `${COOKIE}=; ${cookieFlags(0)}`);

export async function createSession(userId, ip) {
  const token = crypto.randomBytes(32).toString('base64url');
  await q(
    `INSERT INTO sessions(token_hash, user_id, expires_at, last_ip) VALUES ($1,$2, now() + interval '${SESSION_DAYS} days', $3)`,
    [sha(token), userId, ip || null]
  );
  return token;
}
export const destroySession = (token) => q('DELETE FROM sessions WHERE token_hash=$1', [sha(token)]);
export const destroyOtherSessions = (userId, keepToken) =>
  q('DELETE FROM sessions WHERE user_id=$1 AND token_hash <> $2', [userId, sha(keepToken)]);

export async function userFromToken(token) {
  if (!token || token.length < 20) return null;
  const rows = await q(
    `SELECT u.id, u.username, u.person_id FROM sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=$1 AND s.expires_at > now()`,
    [sha(token)]
  );
  if (!rows[0]) return null;
  q(`UPDATE sessions SET expires_at = now() + interval '${SESSION_DAYS} days' WHERE token_hash=$1`, [sha(token)]).catch(() => {});
  return rows[0];
}
export const cleanupSessions = () => q('DELETE FROM sessions WHERE expires_at < now()');

// ---- Sperre gegen Durchprobieren (im Speicher, pro IP und pro Benutzername)
const fails = new Map();
const LIMIT = 5;
export function lockedFor(keys) {
  const now = Date.now();
  let wait = 0;
  for (const k of keys) {
    const f = fails.get(k);
    if (f && f.until > now) wait = Math.max(wait, f.until - now);
  }
  return wait;
}
export function recordFail(keys) {
  const now = Date.now();
  for (const k of keys) {
    const f = fails.get(k) || { n: 0, until: 0 };
    f.n += 1;
    if (f.n >= LIMIT) f.until = now + Math.min(60_000 * 2 ** (f.n - LIMIT), 3_600_000);
    fails.set(k, f);
  }
}
export const recordSuccess = (keys) => keys.forEach((k) => fails.delete(k));
setInterval(() => {
  const now = Date.now();
  for (const [k, f] of fails) if (f.until < now - 3_600_000) fails.delete(k);
}, 600_000).unref();
