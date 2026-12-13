// Antworten der Schnittstelle: wo es auf den Inhalt ankommt, gibt der Aufruf den Typ an, z. B. api.get<Card[]>('/api/cards')
export type Json = any;
// Ein Fehler der Schnittstelle: status = Antwortnummer, offline = Server nicht erreichbar
export type ApiError = Error & { status?: number; offline?: boolean };

let onUnauthorized = () => {};
let onOffline: (offline: boolean) => void = () => {};
let offline = false;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; return () => {}; };
export const setOfflineHandler = (fn: (offline: boolean) => void) => { onOffline = fn; };

async function req<T>(method: string, url: string, body?: unknown, form?: FormData): Promise<T> {
  const headers: Record<string, string> = { 'X-Requested-With': 'theotask' };
  const opts: RequestInit = { method, credentials: 'same-origin', headers };
  if (form) opts.body = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  let r: Response;
  try {
    r = await fetch(url, opts);
  } catch {
    // Server nicht erreichbar: das sagen wir deutlich, statt still nichts zu tun
    if (!offline) { offline = true; onOffline(true); }
    throw Object.assign(new Error('Keine Verbindung zum Server. Läuft er noch?'), { offline: true });
  }
  if (offline) { offline = false; onOffline(false); }
  const isJson = (r.headers.get('content-type') || '').includes('json');
  const data = isJson ? await r.json() : null;
  if (!r.ok) {
    if (r.status === 401 && !url.startsWith('/api/auth/')) onUnauthorized();
    throw Object.assign(new Error(data?.error || (r.status >= 500 ? 'Serverfehler. Bitte noch einmal versuchen.' : 'Fehler')), { status: r.status });
  }
  return data as T;
}

export const api = {
  get: <T = Json>(u: string) => req<T>('GET', u),
  post: <T = Json>(u: string, b?: unknown) => req<T>('POST', u, b ?? {}),
  patch: <T = Json>(u: string, b?: unknown) => req<T>('PATCH', u, b),
  put: <T = Json>(u: string, b?: unknown) => req<T>('PUT', u, b),
  del: <T = Json>(u: string) => req<T>('DELETE', u),
  importBackup: (file: File, password: string) => {
    const f = new FormData();
    f.append('password', password);
    f.append('file', file);
    return req<Json>('POST', '/api/backup/import', undefined, f);
  },
  upload: (u: string, files: File[]) => {
    const f = new FormData();
    for (const file of files) f.append('files', file);
    return req<Json>('POST', u, undefined, f);
  },
};
