// Schutz vor dem Zugriff: wer den Port erreicht, Sicherheits-Header, JSON, CSRF-Prüfung, Prüfung der Adress-Ids
import express, { type Express } from 'express';
import net from 'node:net';
import { TRUST_PROXY, PUBLIC_HOST, ALLOW_FROM } from './config.ts';

export function installGuards(app: Express): void {
  app.disable('x-powered-by');
  app.set('trust proxy', TRUST_PROXY ? TRUST_PROXY.split(',').map((s) => s.trim()).filter(Boolean) : 'loopback'); // X-Forwarded-* nur vom eigenen Proxy

  // Wer den Port erreichen darf. Ohne ALLOW_FROM: jeder, der ihn erreicht (dann Firewall/Proxy davor verlassen).
  if (ALLOW_FROM.length) {
    const list = new net.BlockList();
    for (const a of ALLOW_FROM) {
      const [ip = '', bits] = a.split('/');
      const fam = net.isIP(ip) === 6 ? 'ipv6' : 'ipv4';
      if (bits) list.addSubnet(ip, Number(bits), fam); else list.addAddress(ip, fam);
    }
    list.addAddress('127.0.0.1', 'ipv4'); list.addAddress('::1', 'ipv6');
    app.use((req, res, next) => {
      const raw = req.socket.remoteAddress || '';
      const ip = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
      if (list.check(ip, net.isIP(ip) === 6 ? 'ipv6' : 'ipv4')) return next();
      req.socket.destroy();
    });
  }

  // ---------- Sicherheits-Header
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
    );
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // ---------- CSRF-Schutz: SameSite=Strict plus Pflicht-Header plus Origin-Prüfung bei Schreibzugriffen
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('x-requested-with') !== 'theotask') return res.status(403).json({ error: 'Anfrage abgelehnt.' });
    const origin = req.get('origin');
    if (origin) {
      let ok = false;
      try {
        const h = new URL(origin).host.toLowerCase();
        // Host-Kopf, bei vertrauenswürdigem Proxy zusätzlich X-Forwarded-Host, dazu die festgelegte öffentliche Adresse
        ok = h === (req.get('host') || '').toLowerCase() || (!!TRUST_PROXY && new URL(origin).hostname.toLowerCase() === (req.hostname || '').toLowerCase()) || (!!PUBLIC_HOST && h === PUBLIC_HOST);
      } catch { /* ungültig */ }
      if (!ok) return res.status(403).json({ error: 'Anfrage abgelehnt.' });
    }
    next();
  });

  // Ids in der Adresse: nur echte positive Ganzzahlen im Bereich der Datenbank (int4), sonst gleich "nicht gefunden" statt Serverfehler
  app.param('id', (req, res, next, v) => (/^[1-9]\d{0,9}$/.test(v) && Number(v) <= 2147483647 ? next() : res.status(404).json({ error: 'Nicht gefunden.' })));

}
