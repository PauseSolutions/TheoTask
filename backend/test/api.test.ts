// Tests gegen einen echten Server mit frischer Wegwerf-Datenbank (siehe helpers.js)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, client, TEST_USER, TEST_PASSWORD, addDays, type App, type Client } from './helpers.ts';

let app: App; let api: Client;
before(async () => { app = await startApp(); api = client(app.base); });
after(async () => { await app?.stop(); });

const newPerson = async (name: string, role = 'Ältester') => (await api.post('/api/people', { name, role })).json;
const newTask = async (extra: Record<string, unknown> = {}) => (await api.post('/api/cards', { kind: 'task', title: 'Testaufgabe', ...extra })).json;

describe('Anmeldung', () => {
  test('Ohne Anmeldung ist nichts erreichbar', async () => {
    for (const url of ['/api/bootstrap', '/api/cards', '/api/backup/export']) assert.equal((await client(app.base).get(url)).status, 401, url);
  });
  test('Jede einzelne Schnittstelle verlangt die Anmeldung (Liste aus dem Quelltext von src/routes, damit keine neue vergessen wird)', async () => {
    const fs = await import('node:fs');
    const dir = new URL('../src/routes/', import.meta.url);
    const src = fs.readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => fs.readFileSync(new URL(f, dir), 'utf8')).join('\n');
    const routes = [...src.matchAll(/app\.(get|post|put|patch|delete)\('(\/api[^']*)'/g)].map((m) => [m[1], m[2].replace(/:id/g, '1').replace(/:name/g, 'x.zip')]);
    assert.ok(routes.length > 40, `zu wenige Schnittstellen erkannt: ${routes.length}`);
    const open = new Set(['get /api/auth/status', 'post /api/auth/login', 'post /api/auth/logout']);
    const anon = client(app.base);
    for (const [method, url] of routes) {
      if (open.has(`${method} ${url}`)) continue;
      const r = await anon.call(method.toUpperCase(), url, method === 'get' || method === 'delete' ? undefined : {});
      assert.equal(r.status, 401, `${method.toUpperCase()} ${url} ist ohne Anmeldung erreichbar (Status ${r.status})`);
    }
  });
  test('Status sagt, dass es Benutzer gibt, und keinen Namen ohne Sitzung', async () => {
    const r = await client(app.base).get('/api/auth/status');
    assert.equal(r.status, 200);
    assert.equal(r.json.hasUsers, true);
    assert.equal(r.json.user, null);
  });
  test('Falsches Passwort und unbekannter Benutzer: dieselbe Antwort', async () => {
    const c = client(app.base);
    const a = await c.login(TEST_USER, 'falsches-passwort-xyz');
    const b = await c.login('gibt-es-nicht', 'falsches-passwort-xyz');
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.json.error, b.json.error);
  });
  test('Schreibzugriff ohne Pflicht-Header wird abgelehnt (CSRF)', async () => {
    const r = await client(app.base).post('/api/auth/login', { username: TEST_USER, password: TEST_PASSWORD }, { noCsrf: true });
    assert.equal(r.status, 403);
  });
  test('Fremde Herkunft (Origin) wird abgelehnt', async () => {
    const r = await client(app.base).post('/api/auth/login', { username: TEST_USER, password: TEST_PASSWORD }, { headers: { Origin: 'https://boese.example.org' } });
    assert.equal(r.status, 403);
  });
  test('Anmelden setzt ein sicheres Cookie und öffnet die Daten', async () => {
    const r = await api.login();
    assert.equal(r.status, 200);
    assert.match(String(r.setCookie), /HttpOnly/i);
    assert.match(String(r.setCookie), /SameSite=Strict/i);
    assert.equal((await api.get('/api/bootstrap')).status, 200);
    assert.equal((await api.get('/api/auth/status')).json.user.username, TEST_USER);
  });
  test('Sicherheits-Kopfzeilen sind gesetzt', async () => {
    const r = await api.get('/api/bootstrap');
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.match(String(r.headers.get('content-security-policy')), /default-src 'self'/);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });
  test('Passwort ändern: alt prüfen, Mindestlänge, danach gilt das neue', async () => {
    assert.equal((await api.post('/api/auth/password', { old: 'falsch-falsch-falsch', new: 'ein-neues-passwort-1' })).status, 403);
    assert.equal((await api.post('/api/auth/password', { old: TEST_PASSWORD, new: 'kurz' })).status, 400);
    assert.equal((await api.post('/api/auth/password', { old: TEST_PASSWORD, new: 'ein-neues-passwort-1' })).status, 200);
    const c = client(app.base);
    assert.equal((await c.login(TEST_USER, TEST_PASSWORD)).status, 401);
    assert.equal((await c.login(TEST_USER, 'ein-neues-passwort-1')).status, 200);
    assert.equal((await api.post('/api/auth/password', { old: 'ein-neues-passwort-1', new: TEST_PASSWORD })).status, 200);
  });
  test('Abmelden beendet die Sitzung', async () => {
    const c = client(app.base);
    await c.login();
    assert.equal((await c.get('/api/bootstrap')).status, 200);
    await c.post('/api/auth/logout');
    assert.equal((await c.get('/api/bootstrap')).status, 401);
  });
});

describe('Personen und Projekte', () => {
  test('Personen mit Rolle anlegen, ungültige Rolle und leerer Name werden abgelehnt', async () => {
    const p = await newPerson('Marco', 'Ältester');
    assert.ok(p.id);
    assert.equal((await api.post('/api/people', { name: 'Fehler', role: 'Chef' })).status, 400);
    assert.equal((await api.post('/api/people', { name: '   ', role: 'Ältester' })).status, 400);
    assert.ok((await api.get('/api/bootstrap')).json.people.some((x: { name: string }) => x.name === 'Marco'));
  });
  test('Projekt mit Beginn und Ende: Ende nie vor dem Beginn, auch beim Ändern', async () => {
    assert.equal((await api.post('/api/projects', { name: 'Falsch', start_date: addDays(5), end_date: addDays(1) })).status, 400);
    assert.equal((await api.post('/api/projects', { name: 'Falsch', start_date: 'morgen' })).status, 400);
    const p = (await api.post('/api/projects', { name: 'Zeitraum', start_date: addDays(2), end_date: addDays(10) })).json;
    assert.equal(String(p.start_date).slice(0, 10), addDays(2));
    assert.equal((await api.patch(`/api/projects/${p.id}`, { end_date: addDays(1) })).status, 400);
    assert.equal((await api.patch(`/api/projects/${p.id}`, { start_date: addDays(20) })).status, 400);
    assert.equal((await api.patch(`/api/projects/${p.id}`, { start_date: addDays(3) })).status, 200);
    assert.equal((await api.patch(`/api/projects/${p.id}`, { start_date: null, end_date: null })).status, 200);
    const now = (await api.get('/api/bootstrap')).json.projects.find((x: { id: number }) => x.id === p.id);
    assert.equal(now.start_date, null);
    assert.equal(now.end_date, null);
  });
  test('Projekt anlegen, Symbol ändern (nur erlaubte), löschen', async () => {
    const pr = (await api.post('/api/projects', { name: 'Dienstkomitee' })).json;
    assert.equal(pr.icon, 'briefcase');
    assert.equal((await api.patch(`/api/projects/${pr.id}`, { icon: 'key' })).json.icon, 'key');
    assert.equal((await api.patch(`/api/projects/${pr.id}`, { icon: 'gibt-es-nicht' })).status, 400);
    assert.equal((await api.del(`/api/projects/${pr.id}`)).status, 200);
  });
});

describe('Aufgaben', () => {
  test('Anlegen, ändern, Vertraulich, löschen', async () => {
    const m = await newPerson('Tobias');
    const t = await newTask({ person_ids: [m.id], due_date: addDays(2), confidential: true });
    assert.equal(t.kind, 'task');
    assert.equal(t.confidential, true);
    assert.deepEqual(t.person_ids, [m.id]);
    const up = await api.patch(`/api/cards/${t.id}`, { title: 'Neu', status: 'gefragt' });
    assert.equal(up.status, 200);
    assert.equal(up.json.title, 'Neu');
    assert.equal(up.json.status, 'gefragt');
    assert.equal((await api.del(`/api/cards/${t.id}`)).status, 200);
    assert.equal((await api.get(`/api/cards/${t.id}`)).status, 404);
  });
  test('Ungültige Eingaben werden abgelehnt', async () => {
    assert.equal((await api.post('/api/cards', { kind: 'task', title: '' })).status, 400);
    assert.equal((await api.post('/api/cards', { kind: 'unsinn', title: 'x' })).status, 400);
    const t = await newTask();
    assert.equal((await api.patch(`/api/cards/${t.id}`, { due_date: 'morgen' })).status, 400);
    assert.equal((await api.patch(`/api/cards/${t.id}`, { status: 'zugesagt' })).status, 400);
  });
  test('Erledigen archiviert, Wiederöffnen holt zurück', async () => {
    const t = await newTask();
    await api.patch(`/api/cards/${t.id}`, { archived: true, done_on: addDays(0) });
    assert.equal((await api.get(`/api/cards/${t.id}`)).json.archived, true);
    await api.patch(`/api/cards/${t.id}`, { archived: false, done_on: null });
    assert.equal((await api.get(`/api/cards/${t.id}`)).json.archived, false);
  });
});

describe('Robustheit gegen seltsame Eingaben', () => {
  test('Ungültige Ids in der Adresse ergeben 404, nie einen Serverfehler', async () => {
    for (const id of ['abc', '-1', '0', '1.5', '99999999999', '2147483648', '1e3']) {
      const calls: [string, string, unknown?][] = [['GET', `/api/cards/${id}`], ['PATCH', `/api/cards/${id}`, { title: 'x' }], ['DELETE', `/api/cards/${id}`], ['PATCH', `/api/people/${id}`, { name: 'x' }], ['PATCH', `/api/subtasks/${id}`, { done: true }], ['GET', `/api/attachments/${id}`], ['DELETE', `/api/projects/${id}`]];
      for (const [m, u, b] of calls) {
        const r = await api.call(m, u, b);
        assert.ok(r.status === 404 || r.status === 400, `${m} ${u} -> ${r.status}`);
      }
    }
  });
  test('Ein Datum, das es nicht gibt, wird abgelehnt statt abzustürzen', async () => {
    assert.equal((await api.post('/api/cards', { kind: 'task', title: 'x', due_date: '2026-02-31' })).status, 400);
    const t = await newTask();
    assert.equal((await api.patch(`/api/cards/${t.id}`, { due_date: '2026-04-31' })).status, 400);
  });
  test('Verweise auf nicht vorhandene Personen, Projekte oder Etiketten werden abgelehnt', async () => {
    for (const extra of [{ person_ids: [99999999] }, { project_id: 99999999 }]) {
      assert.equal((await api.post('/api/cards', { kind: 'task', title: 'x', ...extra })).status, 400, JSON.stringify(extra));
    }
  });
  test('Kaputtes JSON ergibt 400', async () => {
    const r = await api.call('POST', '/api/cards', '{kaputt', { headers: { 'Content-Type': 'application/json' } });
    assert.ok(r.status === 400, `Status ${r.status}`);
  });
});

describe('Schritte', () => {
  test('Reihenfolge erzwungen, letzter Schritt schließt die Aufgabe, Wiederöffnen öffnet sie', async () => {
    const a = await newPerson('Schritt-Anna'); const b = await newPerson('Schritt-Bernd');
    const t = await newTask({ title: 'Mit Schritten' });
    const s1 = (await api.post(`/api/cards/${t.id}/subtasks`, { title: 'Erst', person_ids: [a.id] })).json.subtasks[0];
    const s2 = (await api.post(`/api/cards/${t.id}/subtasks`, { title: 'Dann', person_ids: [b.id] })).json.subtasks[1];
    // Schritt 2 vor Schritt 1: nicht erlaubt
    const early = await api.patch(`/api/subtasks/${s2.id}`, { done: true });
    assert.equal(early.status, 409);
    // Schritt 1, dann Schritt 2
    assert.equal((await api.patch(`/api/subtasks/${s1.id}`, { done: true })).status, 200);
    assert.equal((await api.get(`/api/cards/${t.id}`)).json.archived, false, 'noch nicht fertig');
    const fin = await api.patch(`/api/subtasks/${s2.id}`, { done: true });
    assert.equal(fin.status, 200);
    assert.equal(fin.json.archived, true);
    assert.equal(fin.json.status, 'erledigt');
    // Schritt 1 wieder öffnen: auch Schritt 2 wird offen, die Aufgabe ebenfalls
    const re = await api.patch(`/api/subtasks/${s1.id}`, { done: false });
    assert.equal(re.json.archived, false);
    assert.ok(re.json.subtasks.every((s: { done: boolean }) => !s.done));
  });
  test('Schritte lassen sich umbenennen und löschen', async () => {
    const t = await newTask();
    const s = (await api.post(`/api/cards/${t.id}/subtasks`, { title: 'Alt' })).json.subtasks[0];
    assert.equal((await api.patch(`/api/subtasks/${s.id}`, { title: 'Neu' })).json.subtasks[0].title, 'Neu');
    assert.equal((await api.del(`/api/subtasks/${s.id}`)).status, 200);
    assert.equal((await api.get(`/api/cards/${t.id}`)).json.subtasks.length, 0);
  });
});

describe('Bekanntmachungen und Infos', () => {
  test('Ansage-Datum wird gespeichert, Info vertraulich markierbar', async () => {
    const d = addDays(3);
    const a = (await api.post('/api/cards', { kind: 'ann', title: 'Ansage', announce_date: d })).json;
    assert.equal(a.announce_date.slice(0, 10), d);
    const i = (await api.post('/api/cards', { kind: 'info', title: 'Zugang', confidential: true })).json;
    assert.equal(i.confidential, true);
  });
  test('Tags gibt es nicht mehr; Artikel lassen sich einem Projekt zuordnen', async () => {
    assert.equal((await api.post('/api/tags', { name: 'X' })).status, 404);
    const p = await api.post('/api/projects', { name: 'Artikelprojekt' });
    const a = await api.post('/api/cards', { kind: 'article', title: 'Artikel', project_id: p.json.id });
    assert.equal(a.status, 201);
    assert.equal(a.json.project_id, p.json.id);
    assert.equal(a.json.tag_ids, undefined);
  });

  test('Zusammenkunftstag lässt sich einstellen, ungültige Werte nicht', async () => {
    assert.equal((await api.put('/api/settings/meeting_day', { day: 4 })).status, 200);
    assert.equal((await api.put('/api/settings/meeting_day', { day: 9 })).status, 400);
  });
});

describe('Termine (ganztägig)', () => {
  test('Termin anlegen, ändern, mehrtägig, löschen', async () => {
    const d = addDays(5);
    const e = (await api.post('/api/cards', { kind: 'event', title: 'Kreiskongress', event_date: d })).json;
    assert.equal(e.kind, 'event');
    assert.equal(String(e.event_date).slice(0, 10), d);
    assert.equal(e.event_end, null);
    const up = await api.patch(`/api/cards/${e.id}`, { event_end: addDays(7), title: 'Kreiskongress (3 Tage)' });
    assert.equal(up.status, 200);
    assert.equal(String(up.json.event_end).slice(0, 10), addDays(7));
    assert.equal((await api.patch(`/api/cards/${e.id}`, { event_end: null })).json.event_end, null);
    assert.equal((await api.del(`/api/cards/${e.id}`)).status, 200);
  });
  test('Ein Termin braucht ein gültiges Datum, das Ende liegt nicht davor', async () => {
    assert.equal((await api.post('/api/cards', { kind: 'event', title: 'Ohne Datum' })).status, 400);
    assert.equal((await api.post('/api/cards', { kind: 'event', title: 'Kaputt', event_date: '2026-02-31' })).status, 400);
    assert.equal((await api.post('/api/cards', { kind: 'event', title: 'Rückwärts', event_date: addDays(5), event_end: addDays(3) })).status, 400);
    const e = (await api.post('/api/cards', { kind: 'event', title: 'Gut', event_date: addDays(5) })).json;
    assert.equal((await api.patch(`/api/cards/${e.id}`, { event_end: addDays(1) })).status, 400, 'Ende vor Beginn');
    assert.equal((await api.patch(`/api/cards/${e.id}`, { event_date: null })).status, 400, 'Datum entfernen');
    assert.equal((await api.patch(`/api/cards/${e.id}`, { event_date: addDays(9) })).status, 200, 'Verschieben ohne Ende');
    assert.equal((await api.patch(`/api/cards/${e.id}`, { event_date: addDays(2), event_end: addDays(4) })).status, 200);
    assert.equal((await api.patch(`/api/cards/${e.id}`, { event_date: addDays(8) })).status, 400, 'Beginn hinter das bestehende Ende');
  });
  test('Termine gehören zu Personen und Projekten', async () => {
    const pr = (await api.post('/api/projects', { name: 'Kongress' })).json;
    const p = await newPerson('Termin-Teilnehmer');
    const e = (await api.post('/api/cards', { kind: 'event', title: 'Mit Projekt', event_date: addDays(3), project_id: pr.id, person_ids: [p.id] })).json;
    assert.equal(e.project_id, pr.id);
    assert.deepEqual(e.person_ids, [p.id]);
    const all = (await api.get('/api/cards')).json;
    assert.ok(all.some((c: { id: number; kind: string }) => c.id === e.id && c.kind === 'event'));
  });
  test('Andere Kartenarten behalten kein Termin-Datum', async () => {
    const t = (await api.post('/api/cards', { kind: 'task', title: 'Aufgabe', event_date: addDays(2) })).json;
    assert.equal(t.event_date, null);
    assert.equal((await api.patch(`/api/cards/${t.id}`, { event_date: addDays(2) })).json.event_date, null);
  });
});

describe('Notizen und Infos im Projekt', () => {
  test('Eine Info kann zu einem Projekt gehören und bleibt beim Löschen des Projekts erhalten', async () => {
    const pr = (await api.post('/api/projects', { name: 'Mit Notizen' })).json;
    const info = (await api.post('/api/cards', { kind: 'info', title: 'Kontakt Familie Muster', note: '<p>Tel. 030 1234</p>', project_id: pr.id })).json;
    assert.equal(info.project_id, pr.id);
    assert.equal((await api.get(`/api/cards/${info.id}`)).json.project_id, pr.id);
    assert.equal((await api.del(`/api/projects/${pr.id}`)).status, 200);
    const after = (await api.get(`/api/cards/${info.id}`)).json;
    assert.equal(after.project_id, null);
    assert.match(after.note, /030 1234/);
  });
});

describe('Anhänge', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  test('Bild hochladen, inline mit Zwischenspeicher-Kopf holen, löschen', async () => {
    const t = await newTask();
    const fd = new FormData();
    fd.append('files', new Blob([png], { type: 'image/png' }), 'klein.png');
    const up = await api.post(`/api/cards/${t.id}/attachments`, fd);
    assert.equal(up.status, 201);
    const id = up.json[0].id;
    const r = await api.get(`/api/attachments/${id}?inline=1`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'image/png');
    assert.match(String(r.headers.get('cache-control')), /max-age=86400/);
    assert.deepEqual(r.buf, png);
    const dl = await api.get(`/api/attachments/${id}`);
    assert.match(String(dl.headers.get('content-disposition')), /^attachment/);
    assert.equal((await api.del(`/api/attachments/${id}`)).status, 200);
    assert.equal((await api.get(`/api/attachments/${id}`)).status, 404);
  });
});

describe('Sicherung', () => {
  test('Anzahl der behaltenen Sicherungen: Standard 14, einstellbar von 1 bis 90, Ungültiges wird abgelehnt, ältere werden gelöscht', async () => {
    assert.equal((await api.get('/api/backup/status')).json.keep, 14);
    for (const bad of [0, 91, -1, 2.5, '7', null, undefined]) assert.equal((await api.put('/api/backup/settings', { keep: bad })).status, 400, String(bad));
    assert.equal((await api.put('/api/backup/settings', {})).status, 400);
    const r = await api.put('/api/backup/settings', { keep: 2 });
    assert.equal(r.status, 200); assert.equal(r.json.keep, 2);
    assert.equal((await api.get('/api/backup/status')).json.keep, 2, 'bleibt gespeichert');
    for (let i = 0; i < 3; i++) { assert.equal((await api.post('/api/backup/create')).status, 201); await new Promise((res) => setTimeout(res, 1100)); }
    const auto = (await api.get('/api/backup/status')).json.files.filter((f: { kind: string }) => f.kind === 'auto');
    assert.equal(auto.length, 2, 'nur die letzten zwei bleiben');
    assert.equal((await api.put('/api/backup/settings', { keep: 14 })).json.keep, 14);
  });
  test('Export enthält die Daten, Einspielen braucht das Passwort und stellt den Stand wieder her', async () => {
    const keep = await newTask({ title: 'Bleibt nach dem Einspielen' });
    const keepPr = (await api.post('/api/projects', { name: 'Sicherungs-Projekt', start_date: addDays(2), end_date: addDays(40) })).json;
    const keepEv = (await api.post('/api/cards', { kind: 'event', title: 'Termin in der Sicherung', event_date: addDays(4), event_end: addDays(6), project_id: keepPr.id })).json;
    const keepInfo = (await api.post('/api/cards', { kind: 'info', title: 'Info im Projekt', project_id: keepPr.id })).json;
    const exp = await api.get('/api/backup/export');
    assert.equal(exp.status, 200);
    assert.ok(exp.buf.length > 200);
    const gone = await newTask({ title: 'Kommt nach dem Export dazu' });
    const form = (pw?: string) => { const fd = new FormData(); if (pw !== undefined) fd.append('password', pw); fd.append('file', new Blob([new Uint8Array(exp.buf)], { type: 'application/octet-stream' }), 'sicherung.zip'); return fd; };
    assert.equal((await api.post('/api/backup/import', form('falsches-passwort-x'))).status, 403);
    assert.equal((await api.post('/api/backup/import', form())).status, 403);
    const ok = await api.post('/api/backup/import', form(TEST_PASSWORD));
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal((await api.get(`/api/cards/${keep.id}`)).status, 200);
    const ev = (await api.get(`/api/cards/${keepEv.id}`)).json;
    assert.equal(ev.kind, 'event');
    assert.equal(String(ev.event_date).slice(0, 10), addDays(4));
    assert.equal(String(ev.event_end).slice(0, 10), addDays(6));
    assert.equal(ev.project_id, keepPr.id, 'Termin bleibt im Projekt');
    const pr2 = (await api.get('/api/bootstrap')).json.projects.find((x: { id: number }) => x.id === keepPr.id);
    assert.equal(String(pr2.start_date).slice(0, 10), addDays(2), 'Projektbeginn bleibt');
    assert.equal(String(pr2.end_date).slice(0, 10), addDays(40), 'Projektende bleibt');
    assert.equal((await api.get(`/api/cards/${keepInfo.id}`)).json.project_id, keepPr.id, 'Info bleibt im Projekt');
    assert.equal((await api.get(`/api/cards/${gone.id}`)).status, 404);
    // Die Zugänge bleiben beim Einspielen erhalten
    assert.equal((await client(app.base).login()).status, 200);
  });
  test('Kaputte Datei wird abgelehnt und lässt die Daten unberührt', async () => {
    const fd = new FormData();
    fd.append('password', TEST_PASSWORD);
    fd.append('file', new Blob([Buffer.from('das ist kein zip')], { type: 'application/octet-stream' }), 'kaputt.zip');
    const before = (await api.get('/api/cards')).json.length;
    const r = await api.post('/api/backup/import', fd);
    assert.ok(r.status >= 400 && r.status < 500, `Status ${r.status}`);
    assert.equal((await api.get('/api/cards')).json.length, before);
  });
});

describe('Excel-Export', () => {
  // Liest die Einträge einer ZIP-Datei aus dem Speicher
  const unzip = async (buf: Buffer): Promise<Record<string, string>> => {
    const yauzl = (await import('yauzl')).default;
    return new Promise<Record<string, string>>((resolve, reject) => yauzl.fromBuffer(buf, { lazyEntries: true }, (err, zf) => {
      if (err || !zf) return reject(err);
      const out: Record<string, string> = {};
      zf.on('entry', (e) => zf.openReadStream(e, (er, st) => {
        if (er || !st) return reject(er);
        const chunks: Buffer[] = [];
        st.on('data', (c: Buffer) => chunks.push(c)); st.on('end', () => { out[e.fileName] = Buffer.concat(chunks).toString('utf8'); zf.readEntry(); });
      }));
      zf.on('end', () => resolve(out));
      zf.readEntry();
    }));
  };
  test('Aufgabenliste lässt sich als Excel-Datei laden, mit Inhalt, Datum und Sonderzeichen', async () => {
    const who = await newPerson('Excel-Person', 'Ältester');
    await newTask({ title: 'Kosten <Saal> & "Heizung" prüfen', due_date: '2026-12-24', person_ids: [who.id] });
    const r = await api.get('/api/export/tasks.xlsx?split=1');
    assert.equal(r.status, 200);
    assert.match(String(r.headers.get('content-type')), /spreadsheetml/);
    assert.equal(r.buf.subarray(0, 2).toString(), 'PK');
    const f = await unzip(r.buf);
    for (const need of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml']) assert.ok(f[need], `${need} fehlt`);
    assert.match(f['xl/workbook.xml'], /name="Alle"/);
    assert.match(f['xl/workbook.xml'], /name="Excel-Person"/, 'Blatt je Person fehlt');
    assert.ok(f['xl/worksheets/sheet1.xml'].includes('Kosten &lt;Saal&gt; &amp; &quot;Heizung&quot; prüfen'), 'Titel nicht richtig maskiert');
    assert.ok(f['xl/worksheets/sheet1.xml'].includes('<v>46380</v>'), 'Datum 24.12.2026 muss die Excel-Zahl 46380 sein');
    assert.ok(f['xl/worksheets/sheet1.xml'].includes('state="frozen"'), 'Kopfzeile nicht fixiert');
  });
  test('Filter nach Person: nur deren Aufgaben', async () => {
    const who = await newPerson('Nur-Diese', 'DAG');
    await newTask({ title: 'Gehört Nur-Diese', person_ids: [who.id] });
    await newTask({ title: 'Gehört niemandem sonst' });
    const f = await unzip((await api.get(`/api/export/tasks.xlsx?person=${who.id}`)).buf);
    assert.ok(f['xl/worksheets/sheet1.xml'].includes('Gehört Nur-Diese'));
    assert.ok(!f['xl/worksheets/sheet1.xml'].includes('Gehört niemandem sonst'));
  });
});

describe('Sperre bei vielen Fehlversuchen', () => {
  test('Nach fünf Fehlversuchen wird gesperrt, auch das richtige Passwort kommt dann nicht durch', async () => {
    // eigener Server-Prozess auf derselben Datenbank, damit die Sperre die anderen Tests nicht trifft
    const other = await startApp({ db: app.db });
    try {
      const c = client(other.base);
      for (let i = 0; i < 5; i++) assert.equal((await c.login(TEST_USER, `falsch-nummer-${i}-xxxx`)).status, 401);
      const locked = await c.login(TEST_USER, TEST_PASSWORD);
      assert.equal(locked.status, 429);
      assert.ok(locked.headers.get('retry-after'));
    } finally { await other.stop(); }
  });
});

describe('Zeitzone', () => {
  // Mit zwei weit auseinander liegenden Zeitzonen unterscheidet sich "heute" von UTC garantiert in mindestens einer.
  for (const tz of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
    test(`"Erledigt am" folgt der eingestellten Zeitzone (${tz}), nicht dem UTC-Datum`, async () => {
      const other = await startApp({ db: app.db, env: { TZ: tz } });
      try {
        const c = client(other.base);
        await c.login();
        const t = (await c.post('/api/cards', { kind: 'task', title: `Zeitzone ${tz}` })).json;
        const s = (await c.post(`/api/cards/${t.id}/subtasks`, { title: 'Einziger Schritt' })).json.subtasks[0];
        const done = (await c.patch(`/api/subtasks/${s.id}`, { done: true })).json;
        const expected = new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(new Date());
        assert.equal(String(done.done_on).slice(0, 10), expected);
        assert.equal(String(done.subtasks[0].done_on).slice(0, 10), expected);
      } finally { await other.stop(); }
    });
  }
  test('Ohne Angabe gilt Europe/Berlin', async () => {
    const out = await new Promise((resolve) => {
      import('node:child_process').then(({ execFile }) => execFile(process.execPath, ['-e', "delete process.env.TZ; const m = await import('./src/db.ts'); console.log(m.TIMEZONE); process.exit(0)", '--input-type=module'], { cwd: new URL('..', import.meta.url).pathname, env: { ...process.env, TZ: '' } }, (e, so) => resolve(so.trim())));
    });
    assert.equal(out, 'Europe/Berlin');
  });
});
