let onUnauthorized = () => {};
let onOffline = () => {};
let offline = false;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };
export const setOfflineHandler = (fn) => { onOffline = fn; };

async function req(method, url, body, form) {
  const opts = { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'theotask' } };
  if (form) opts.body = form;
  else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  let r;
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
  return data;
}

export const api = {
  get: (u) => req('GET', u),
  post: (u, b) => req('POST', u, b ?? {}),
  patch: (u, b) => req('PATCH', u, b),
  put: (u, b) => req('PUT', u, b),
  del: (u) => req('DELETE', u),
  importBackup: (file, password) => {
    const f = new FormData();
    f.append('password', password);
    f.append('file', file);
    return req('POST', '/api/backup/import', undefined, f);
  },
  upload: (u, files) => {
    const f = new FormData();
    for (const file of files) f.append('files', file);
    return req('POST', u, undefined, f);
  },
};
