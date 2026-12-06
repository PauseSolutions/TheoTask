// Service Worker: macht die Oberfläche installierbar und startet sie auch bei schlechtem Netz.
// Daten (/api) werden NIE zwischengespeichert, sie sind privat und müssen immer frisch vom Server kommen.
const CACHE = 'theotask-shell-v1';
const SHELL = ['/', '/favicon.svg', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

const OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Keine Verbindung</title>'
  + '<body style="font:16px system-ui;margin:0;display:grid;place-items:center;min-height:100vh;background:#F4F3EF;color:#1C1F23;text-align:center;padding:24px">'
  + '<div><h1 style="font-size:22px">Keine Verbindung zum Server</h1><p>Prüfe das Netz oder ob der Server läuft, dann neu laden.</p>'
  + '<button onclick="location.reload()" style="font:inherit;padding:12px 20px;border-radius:12px;border:0;background:#0E6B73;color:#fff">Erneut versuchen</button></div>';

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // immer direkt zum Server

  // Seiten: erst Netz, bei Ausfall die zuletzt geladene Oberfläche
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res; })
        .catch(() => caches.match('/').then((r) => r || new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))),
    );
    return;
  }

  // Dateien der Oberfläche (Skripte, Schriften, Symbole): aus dem Zwischenspeicher, im Hintergrund erneuern
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }),
  );
});
