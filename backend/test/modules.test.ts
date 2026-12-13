// Unit-Tests der einzelnen Module des Servers (ohne Datenbank und Server): Prüfungen, Anmeldung, Sicherungsformat, Excel, ZIP
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import yauzl from 'yauzl';
import { hashPassword, verifyPassword, parseCookies, setSessionCookie, clearSessionCookie, lockedFor, recordFail, recordSuccess, COOKIE } from '../src/auth.ts';
import { text, oneOf, nullable, date, bool, id, isDate, CARD_FIELDS, KINDS, RUBRIC_ICONS, eventError } from '../src/validate.ts';
import { pickFields, idList, deDate, badInput } from '../src/cardsLib.ts';
import { wrap, bad, notFound, cleanName, icon, ROLES } from '../src/http.ts';
import { normalizeFollowup, DEFAULT_FOLLOWUP, DEFAULT_TEMPLATE } from '../src/db.ts';
import { sheetName, writeWorkbook } from '../src/xlsx.ts';
import { createZip } from '../src/zip.ts';
import { validate, BackupError, BACKUP_NAME } from '../src/backup.ts';
import type { Json } from './helpers.ts';

// Hilfen: ZIP aus dem Speicher lesen, Antwort-Attrappe für Express
async function collect(build: (out: Writable) => Promise<void>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  const out = new Writable({ write(c, _e, cb) { chunks.push(Buffer.from(c)); cb(); } });
  await build(out);
  return Buffer.concat(chunks);
}
const unzip = (buf: Buffer): Promise<Record<string, string>> => new Promise((resolve, reject) => yauzl.fromBuffer(buf, { lazyEntries: true }, (err, zf) => {
  if (err || !zf) return reject(err);
  const files: Record<string, string> = {};
  zf.on('entry', (e) => zf.openReadStream(e, (er, st) => {
    if (er || !st) return reject(er);
    const parts: Buffer[] = [];
    st.on('data', (c: Buffer) => parts.push(c)); st.on('end', () => { files[e.fileName] = Buffer.concat(parts).toString('utf8'); zf.readEntry(); });
  }));
  zf.on('end', () => resolve(files));
  zf.readEntry();
}));
const fakeRes = () => { const r = { headers: {} as Record<string, string>, code: 200, body: undefined as unknown, setHeader(k: string, v: string) { r.headers[k] = v; return r; }, status(c: number) { r.code = c; return r; }, json(b: unknown) { r.body = b; return r; } }; return r; };

describe('Eingabeprüfung (validate.ts)', () => {
  test('text: Länge und Typ', () => {
    const t = text(5);
    assert.equal(t('abc'), 'abc'); assert.equal(t('abcdef'), undefined); assert.equal(t(5), undefined); assert.equal(t(null), undefined);
  });
  test('oneOf: nur erlaubte Werte', () => {
    const r = oneOf('a', 'b');
    assert.equal(r('a'), 'a'); assert.equal(r('c'), undefined); assert.equal(r(undefined), undefined);
  });
  test('nullable lässt null durch und prüft sonst', () => {
    const d = nullable(date);
    assert.equal(d(null), null); assert.equal(d('2026-12-10'), '2026-12-10'); assert.equal(d('2026-13-40'), undefined); assert.equal(d(undefined), undefined);
  });
  test('bool, id', () => {
    assert.equal(bool(true), true); assert.equal(bool('true'), undefined); assert.equal(bool(1), undefined);
    assert.equal(id(5), 5); assert.equal(id(0), undefined); assert.equal(id(-1), undefined); assert.equal(id(2 ** 31), undefined); assert.equal(id(1.5), undefined); assert.equal(id('3'), undefined);
  });
  test('isDate: echte Kalendertage, Schaltjahre, Grenzen', () => {
    for (const ok of ['2026-12-31', '2028-02-29', '1900-01-01', '2200-12-31']) assert.equal(isDate(ok), true, ok);
    for (const no of ['2027-02-29', '2026-02-31', '2026-04-31', '1899-12-31', '2201-01-01', '2026-1-1', '26-01-01', '', null, 20261210, '2026-12-10T10:00:00']) assert.equal(isDate(no), false, String(no));
  });
  test('Kartenfelder: jedes Feld prüft seinen Typ', () => {
    const f = CARD_FIELDS;
    assert.equal(f.title('  Titel  '), 'Titel'); assert.equal(f.title('   '), undefined); assert.equal(f.title('x'.repeat(501)), undefined); assert.equal(f.title(5), undefined);
    assert.equal(f.note('x'.repeat(200000)) !== undefined, true); assert.equal(f.note('x'.repeat(200001)), undefined);
    assert.equal(f.status('gefragt'), 'gefragt'); assert.equal(f.status('zugesagt'), undefined);
    assert.equal(f.channel('E-Mail'), 'E-Mail'); assert.equal(f.channel('Brief'), undefined);
    assert.equal(f.rubric_id(null), null); assert.equal(f.project_id(3), 3); assert.equal(f.project_id('3'), undefined);
    assert.equal(f.confidential(false), false); assert.equal(f.converted('x'), undefined);
    assert.equal(f.event_date('2026-12-24'), '2026-12-24'); assert.equal(f.event_end(null), null);
  });
  test('Kartenarten und Symbole', () => {
    assert.deepEqual([...KINDS], ['task', 'ann', 'agenda', 'article', 'info', 'event']);
    assert.ok(RUBRIC_ICONS.includes('briefcase') && RUBRIC_ICONS.includes('lock'));
  });
  test('eventError: Beginn nötig, Ende nicht davor', () => {
    assert.equal(eventError('2026-12-10', undefined), null);
    assert.equal(eventError('2026-12-10', '2026-12-10'), null);
    assert.equal(eventError(undefined, undefined), 'Ein Termin braucht ein Datum.');
    assert.equal(eventError('2026-12-10', '2026-12-09'), 'Das Ende liegt vor dem Beginn.');
  });
});

describe('Karten aus Anfragen (cardsLib.ts)', () => {
  test('pickFields nimmt nur bekannte, gesendete Felder und bereinigt sie', () => {
    assert.deepEqual(pickFields({ title: ' A ', status: 'offen', hacker: 'x', id: 99 }), { title: 'A', status: 'offen' });
  });
  test('pickFields: only schränkt weiter ein', () => assert.deepEqual(pickFields({ title: 'A', archived: true }, ['archived']), { archived: true }));
  test('pickFields: ungültiger Wert wirft einen 400er Fehler mit Feldname', () => {
    assert.throws(() => pickFields({ status: 'unsinn' }), (e: Error & { status?: number }) => e.status === 400 && /status/.test(e.message));
  });
  test('pickFields: kein Body, kein Objekt', () => { assert.deepEqual(pickFields(undefined), {}); assert.deepEqual(pickFields(null), {}); assert.deepEqual(pickFields('x'), {}); });
  test('idList: undefined bleibt undefined, doppelte fallen weg, Ungültiges wirft', () => {
    assert.equal(idList(undefined), undefined);
    assert.deepEqual(idList([1, 2, 2, 3]), [1, 2, 3]);
    assert.deepEqual(idList([]), []);
    for (const bad of ['x', [0], [1, 'a'], [1.5], Array.from({ length: 201 }, (_, i) => i + 1)]) assert.throws(() => idList(bad), (e: Error & { status?: number }) => e.status === 400);
  });
  test('badInput trägt den Status 400', () => assert.equal(badInput('x').status, 400));
  test('deDate formatiert deutsch, ohne Datum „keine“', () => {
    assert.match(deDate('2026-12-24'), /Do\.?,? 24\. Dez/);
    assert.equal(deDate(null), 'keine');
  });
});

describe('Helfer der Schnittstellen (http.ts)', () => {
  test('cleanName: getrimmt, höchstens 80 Zeichen, Text', () => {
    assert.equal(cleanName('  Max  '), 'Max'); assert.equal(cleanName(''), undefined); assert.equal(cleanName('   '), undefined); assert.equal(cleanName('x'.repeat(81)), undefined); assert.equal(cleanName(5), undefined);
  });
  test('icon und Rollen', () => {
    assert.equal(icon('key'), 'key'); assert.equal(icon('gibtsnicht'), undefined); assert.equal(icon(5), undefined);
    assert.equal(ROLES('DAG'), 'DAG'); assert.equal(ROLES('Chef'), undefined);
  });
  test('bad und notFound antworten mit 400 bzw. 404 und deutschem Text', () => {
    const r1 = fakeRes(); bad(r1 as never); assert.equal(r1.code, 400); assert.deepEqual(r1.body, { error: 'Ungültige Eingabe.' });
    const r2 = fakeRes(); bad(r2 as never, 'Titel fehlt.'); assert.deepEqual(r2.body, { error: 'Titel fehlt.' });
    const r3 = fakeRes(); notFound(r3 as never); assert.equal(r3.code, 404);
  });
  test('wrap gibt Fehler aus async-Schnittstellen an next weiter', async () => {
    const seen: unknown[] = [];
    await new Promise<void>((resolve) => { wrap(async () => { throw new Error('kaputt'); })({} as never, {} as never, ((e: unknown) => { seen.push(e); resolve(); }) as never); });
    assert.equal((seen[0] as Error).message, 'kaputt');
    let ran = false;
    wrap(async () => { ran = true; })({} as never, {} as never, (() => assert.fail('next darf nicht laufen')) as never);
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(ran, true);
  });
});

describe('Anmeldung (auth.ts)', () => {
  test('verifyPassword: falsches Format und leerer Hash scheitern, ohne zu werfen', async () => {
    assert.equal(await verifyPassword('x', ''), false);
    assert.equal(await verifyPassword('x', null), false);
    const h = await hashPassword('richtiges-passwort');
    assert.equal(await verifyPassword('richtiges-passwort', h), true);
    assert.equal(await verifyPassword('richtiges-passwort ', h), false);
    assert.equal(await verifyPassword('RICHTIGES-PASSWORT', h), false);
  });
  test('Der Hash trägt die Kostenparameter und ist base64', async () => {
    const [kind, N, r, p, salt, key] = (await hashPassword('x-x-x-x-x-x-x')).split('$');
    assert.equal(kind, 'scrypt'); assert.equal(N, '32768'); assert.equal(r, '8'); assert.equal(p, '1');
    assert.equal(Buffer.from(salt ?? '', 'base64').length, 16); assert.equal(Buffer.from(key ?? '', 'base64').length, 64);
  });
  test('parseCookies: Leerzeichen, URL-Zeichen, kaputte Teile, leer', () => {
    assert.deepEqual({ ...parseCookies('a=1;b=2 ;  c=3') }, { a: '1', b: '2', c: '3' });
    assert.deepEqual({ ...parseCookies('x=a%20b') }, { x: 'a b' });
    assert.deepEqual({ ...parseCookies('=leer; ohnegleich; ok=1') }, { ok: '1' });
    assert.deepEqual({ ...parseCookies('') }, {});
    assert.deepEqual({ ...parseCookies('kaputt=%E0%A4%A') }, {});
  });
  test('Cookie: HttpOnly, SameSite=Strict, 14 Tage; Secure nur wenn nicht ausgeschaltet', () => {
    const old = process.env.COOKIE_SECURE;
    try {
      delete process.env.COOKIE_SECURE;
      const r1 = fakeRes(); setSessionCookie(r1 as never, 'tok');
      assert.match(r1.headers['Set-Cookie'] ?? '', new RegExp(`^${COOKIE}=tok; Path=/; HttpOnly; SameSite=Strict; Max-Age=1209600; Secure$`));
      process.env.COOKIE_SECURE = '0';
      const r2 = fakeRes(); setSessionCookie(r2 as never, 'tok');
      assert.doesNotMatch(r2.headers['Set-Cookie'] ?? '', /Secure/);
      const r3 = fakeRes(); clearSessionCookie(r3 as never);
      assert.match(r3.headers['Set-Cookie'] ?? '', /Max-Age=0/);
    } finally { if (old === undefined) delete process.env.COOKIE_SECURE; else process.env.COOKIE_SECURE = old; }
  });
  test('Sperre: nach 5 Fehlern gesperrt, Erfolg hebt auf, Schlüssel sind unabhängig, Wartezeit wächst', () => {
    const a = [`ip:t1-${Math.random()}`, `user:t1-${Math.random()}`]; const b = [`ip:t2-${Math.random()}`];
    for (let i = 0; i < 4; i++) recordFail(a);
    assert.equal(lockedFor(a), 0, 'vier Fehler sperren noch nicht');
    recordFail(a);
    const w5 = lockedFor(a);
    assert.ok(w5 > 55_000 && w5 <= 60_000, `erste Sperre ca. 1 Minute, war ${w5}`);
    assert.equal(lockedFor(b), 0, 'andere Schlüssel bleiben frei');
    recordFail(a);
    assert.ok(lockedFor(a) > w5, 'jeder weitere Fehler verlängert');
    recordSuccess(a);
    assert.equal(lockedFor(a), 0);
  });
  test('Sperre: ein gesperrter Schlüssel sperrt, auch wenn der andere frei ist', () => {
    const user = `user:t3-${Math.random()}`; const ip = `ip:t3-${Math.random()}`;
    for (let i = 0; i < 5; i++) recordFail([user]);
    assert.ok(lockedFor([ip, user]) > 0);
    assert.equal(lockedFor([ip]), 0);
  });
});

describe('Vorlagen (db.ts)', () => {
  test('normalizeFollowup: ältere Form {subject, msg} wird übernommen', () => {
    assert.deepEqual(normalizeFollowup({ subject: 'Hallo', msg: 'Alte Nachricht' }), { subject: 'Hallo', one: 'Alte Nachricht', many: DEFAULT_FOLLOWUP.many });
  });
  test('normalizeFollowup: Müll und leere Werte fallen auf die Standardvorlage zurück', () => {
    assert.deepEqual(normalizeFollowup(null), DEFAULT_FOLLOWUP);
    assert.deepEqual(normalizeFollowup('x'), DEFAULT_FOLLOWUP);
    assert.deepEqual(normalizeFollowup({ subject: 5, one: '  ', many: '' }), DEFAULT_FOLLOWUP);
    assert.equal(normalizeFollowup({ subject: 'Wie steht es mit {aufgabe}?' }).subject, DEFAULT_FOLLOWUP.subject, 'alter Betreff mit Platzhalter wird ersetzt');
  });
  test('Standardvorlagen enthalten die Platzhalter und keine Personendaten', () => {
    assert.match(DEFAULT_TEMPLATE.item, /\{titel\}/); assert.match(DEFAULT_FOLLOWUP.many, /\{liste\}/); assert.match(DEFAULT_FOLLOWUP.one, /\{aufgabe\}/);
  });
});

describe('Excel-Datei (xlsx.ts)', () => {
  test('sheetName: verbotene Zeichen, 31 Zeichen, eindeutig, nie leer', () => {
    const used = new Set<string>();
    assert.equal(sheetName('Max [Mustermann]: X/Y?', used), 'Max  Mustermann   X Y');
    assert.equal(sheetName('Alle', used), 'Alle');
    assert.equal(sheetName('alle', used), 'alle (2)', 'Groß-/Kleinschreibung zählt nicht');
    assert.equal(sheetName('Alle', used), 'Alle (3)');
    assert.equal(sheetName('x'.repeat(40), used).length, 31);
    assert.equal(sheetName('   ', used), 'Blatt');
    const long1 = sheetName('y'.repeat(40), used); const long2 = sheetName('y'.repeat(40), used);
    assert.ok(long2.length <= 31 && long1 !== long2);
  });
  const columns = [{ header: 'Name', width: 20 }, { header: 'Datum', width: 12, date: true }, { header: 'Zahl', width: 8 }];
  test('Arbeitsmappe: Pflichtdateien, Blattnamen, Kopfzeile fixiert, Filter über alle Spalten', async () => {
    const zip = await unzip(await collect((o) => writeWorkbook(o, [{ name: 'Alle', columns, rows: [['A', '2026-12-24', '1']] }, { name: 'Leer', columns, rows: [] }])));
    for (const f of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) assert.ok(zip[f], `${f} fehlt`);
    assert.match(zip['xl/workbook.xml']!, /name="Alle"[\s\S]*name="Leer"/);
    assert.match(zip['xl/worksheets/sheet1.xml']!, /state="frozen"/);
    assert.match(zip['xl/worksheets/sheet1.xml']!, /<autoFilter ref="A1:C2"\/>/);
    assert.match(zip['xl/worksheets/sheet2.xml']!, /<autoFilter ref="A1:C1"\/>/, 'leeres Blatt: Filter nur über die Kopfzeile');
  });
  test('Datum wird zur Excel-Zahl (Tage seit 30.12.1899), leere Zellen bleiben leer', async () => {
    const x = (await unzip(await collect((o) => writeWorkbook(o, [{ name: 'S', columns, rows: [['A', '2026-12-24', null], ['B', '1900-03-01', undefined], ['C', '', '']] }]))))['xl/worksheets/sheet1.xml']!;
    assert.match(x, /<c r="B2" s="3"><v>46380<\/v><\/c>/);
    assert.match(x, /<c r="B3" s="3"><v>61<\/v><\/c>/, '1.3.1900 ist die Zahl 61');
    assert.match(x, /<c r="C2" s="2"\/>/);
    assert.match(x, /<c r="B4" s="2"\/>/);
  });
  test('Sonderzeichen und Steuerzeichen werden maskiert bzw. entfernt', async () => {
    const x = (await unzip(await collect((o) => writeWorkbook(o, [{ name: 'S', columns, rows: [['A & B <c> "d" \u0001\u0008ok', null, null]] }]))))['xl/worksheets/sheet1.xml']!;
    assert.ok(x.includes('A &amp; B &lt;c&gt; &quot;d&quot; ok'));
    assert.doesNotMatch(x, /[\u0000-\u0008]/);
  });
  test('Mehr als 26 Spalten: AA, AB ...', async () => {
    const many = Array.from({ length: 28 }, (_, i) => ({ header: `K${i + 1}` }));
    const x = (await unzip(await collect((o) => writeWorkbook(o, [{ name: 'S', columns: many, rows: [Array.from({ length: 28 }, () => 'x')] }]))))['xl/worksheets/sheet1.xml']!;
    assert.match(x, /<c r="AB1"/); assert.match(x, /<autoFilter ref="A1:AB2"\/>/);
  });
  test('Der Kopf ist fett, weiß auf grünblau; Zellen oben ausgerichtet und umbrochen', async () => {
    const st = (await unzip(await collect((o) => writeWorkbook(o, [{ name: 'S', columns, rows: [] }]))))['xl/styles.xml']!;
    assert.match(st, /<b\/>/); assert.match(st, /FF0E6B73/); assert.match(st, /wrapText="1"/); assert.match(st, /DD\.MM\.YYYY/);
  });
});

describe('ZIP (zip.ts)', () => {
  test('Texte, Binärdaten und Dateien landen im Archiv, Reihenfolge und Inhalt stimmen', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-test-'));
    const file = path.join(dir, 'daten.bin'); fs.writeFileSync(file, 'Inhalt der Datei ä');
    try {
      const zip = await unzip(await collect(async (o) => { const z = createZip(o); z.add('a.txt', 'Hallo ä'); z.add('b.bin', Buffer.from([65, 66, 67])); z.addFile('files/1', file); await z.finish(); }));
      assert.deepEqual(Object.keys(zip), ['a.txt', 'b.bin', 'files/1']);
      assert.equal(zip['a.txt'], 'Hallo ä'); assert.equal(zip['b.bin'], 'ABC'); assert.equal(zip['files/1'], 'Inhalt der Datei ä');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  test('Fehler im Zielstrom werden gemeldet, nicht verschluckt', async () => {
    const out = new PassThrough();
    const z = createZip(out);
    z.add('a.txt', 'x');
    const done = z.finish();
    out.destroy(new Error('Platte voll'));
    await assert.rejects(done, /Platte voll/);
  });
  test('Fehlende Datei: Fehler beim Abschluss', async () => {
    await assert.rejects(collect(async (o) => { const z = createZip(o); z.addFile('x', '/gibt/es/nicht'); await z.finish(); }));
  });
});

// ---- Sicherungsformat (backup.ts validate): Eingabe ist ungeprüft, Ausgabe fest typisiert
const minimal = (): Json => ({
  people: [{ id: 1, name: 'Felix', role: 'Ältester', archived: false }, { id: 2, name: 'Max', role: 'DAG', archived: false }],
  projects: [{ id: 1, name: 'Kongress', end_date: '2026-12-20', archived: false }],
  tags: [{ id: 1, name: 'Dienst' }],
  rubrics: [{ id: 1, name: 'Listen', icon: 'list', tone: 1, position: 1 }],
  cards: [
    { id: 1, kind: 'task', title: 'Aufgabe', due_date: '2026-12-10', project_id: 1, rubric_id: null, status: 'offen', created_at: '2026-12-01T10:00:00Z' },
    { id: 2, kind: 'info', title: 'Info', rubric_id: 1 },
    { id: 3, kind: 'event', title: 'Termin', event_date: '2026-12-24', event_end: '2026-12-26', project_id: 1 },
  ],
  card_people: [{ card_id: 1, person_id: 1 }], card_tags: [{ card_id: 1, tag_id: 1 }],
  comments: [{ id: 1, card_id: 1, kind: 'history', text: 'Angelegt', created_at: '2026-12-01T10:00:00Z' }],
  attachments: [{ id: 1, card_id: 1, filename: 'plan.pdf', mime: 'application/pdf', size: 100, created_at: '2026-12-01T10:00:00Z', has_file: true }],
  subtasks: [{ id: 1, card_id: 1, position: 0, title: 'Schritt', done: true, done_on: '2026-12-02', created_at: '2026-12-01T10:00:00Z' }],
  subtask_people: [{ subtask_id: 1, person_id: 2 }],
  settings: [{ key: 'email_template', value: { head: 'a', item: 'b', foot: 'c' } }, { key: 'congregation', value: { name: ' Spandau-Ost ' } }, { key: 'meeting_day', value: { day: 4 } }],
});
const rejects = (mutate: (d: Json) => void, re: RegExp) => { const d = minimal(); mutate(d); assert.throws(() => validate(d), (e: unknown) => e instanceof BackupError && e.status === 400 && re.test(e.message)); };

describe('Sicherungsformat (validate in backup.ts)', () => {
  test('Eine vollständige Sicherung wird übernommen und bereinigt', () => {
    const v = validate(minimal());
    assert.equal(v.people.length, 2); assert.equal(v.cards.length, 3);
    assert.equal(v.cards[0]?.title, 'Aufgabe'); assert.equal(v.cards[0]?.project_id, 1);
    assert.equal(v.cards[0]?.created_at, '2026-12-01T10:00:00.000Z');
    assert.equal(v.congregation, 'Spandau-Ost');
    assert.equal(v.meetingDay, 4);
    assert.deepEqual(v.template, { head: 'a', item: 'b', foot: 'c' });
    assert.equal(v.projects[0]?.icon, 'briefcase', 'fehlendes Symbol bekommt den Standard');
    assert.equal(v.projects[0]?.start_date, null);
  });
  test('Termine behalten Beginn und Ende, andere Arten verlieren event_*', () => {
    const d = minimal(); d.cards[0].event_date = '2026-12-01'; d.cards[0].event_end = '2026-12-02';
    const v = validate(d);
    assert.equal(v.cards[2]?.event_date, '2026-12-24'); assert.equal(v.cards[2]?.event_end, '2026-12-26');
    assert.equal(v.cards[0]?.event_date, null); assert.equal(v.cards[0]?.event_end, null);
  });
  test('Ältere Sicherungen: Rolle „Extern“, Stand „zugesagt“, Rubrik als Text, fehlende Teile', () => {
    const d = minimal();
    d.people[1].role = 'Extern'; d.cards[0].status = 'zugesagt'; delete d.rubrics; delete d.subtasks; delete d.subtask_people; delete d.settings;
    d.cards[1] = { id: 2, kind: 'info', title: 'Alt', rubric: 'Zugänge' }; delete d.cards[1].rubric_id;
    const v = validate(d);
    assert.equal(v.people[1]?.role, 'Verkündiger');
    assert.equal(v.cards[0]?.status, 'gefragt');
    assert.equal(v.rubrics[0]?.name, 'Zugänge'); assert.equal(v.cards[1]?.rubric_id, v.rubrics[0]?.id);
    assert.deepEqual(v.subtasks, []); assert.equal(v.template, null);
  });
  test('Dateinamen werden gesäubert, unbekannte Dateitypen sicher gemacht', () => {
    const d = minimal(); d.attachments[0] = { id: 1, card_id: 1, filename: 'a/b\\c\u0001.exe', mime: 'text/html', size: 'x' };
    const a = validate(d).attachments[0]!;
    assert.equal(a.filename, 'a_b_c_.exe'); assert.equal(a.mime, 'application/octet-stream'); assert.equal(a.size, 0);
  });
  test('Fehlende Pflichtteile', () => {
    for (const k of ['people', 'projects', 'tags', 'cards', 'card_people', 'card_tags', 'comments', 'attachments']) rejects((d) => { delete d[k]; }, new RegExp(k));
    assert.throws(() => validate(null), BackupError);
    assert.throws(() => validate('x'), BackupError);
  });
  test('Personen: doppelter Name, falsche Rolle, leerer Name, doppelte Nummer', () => {
    rejects((d) => { d.people[1].name = 'Felix'; }, /doppelte Personennamen/);
    rejects((d) => { d.people[0].role = 'Chef'; }, /Person ungültig/);
    rejects((d) => { d.people[0].name = '   '; }, /Person ungültig/);
    rejects((d) => { d.people[1].id = 1; }, /doppelte ID/);
    rejects((d) => { d.people[0].id = 0; }, /ungültige ID/);
  });
  test('Projekte: Ende vor Beginn, kaputtes Datum, unbekanntes Symbol', () => {
    rejects((d) => { d.projects[0].start_date = '2026-12-25'; }, /Projekt ungültig/);
    rejects((d) => { d.projects[0].end_date = '2026-02-30'; }, /Projekt ungültig/);
    rejects((d) => { d.projects[0].icon = 'unbekannt'; }, /Projekt ungültig/);
  });
  test('Karten: falsche Art, Feldfehler, Titel fehlt, Termin ohne Datum, Verweise ins Leere', () => {
    rejects((d) => { d.cards[0].kind = 'gibtsnicht'; }, /Kartenart/);
    rejects((d) => { d.cards[0].due_date = 'morgen'; }, /Feld due_date/);
    rejects((d) => { d.cards[0].title = ''; }, /Feld title|ohne Titel/);
    rejects((d) => { delete d.cards[2].event_date; }, /Termin ungültig/);
    rejects((d) => { d.cards[2].event_end = '2026-12-01'; }, /Termin ungültig/);
    rejects((d) => { d.cards[0].project_id = 99; }, /unbekanntes Projekt/);
    rejects((d) => { d.cards[1].rubric_id = 99; }, /unbekannte Rubrik/);
    rejects((d) => { d.card_people.push({ card_id: 99, person_id: 1 }); }, /unbekannter Verweis/);
    rejects((d) => { d.card_tags.push({ card_id: 1, tag_id: 99 }); }, /unbekannter Verweis/);
    rejects((d) => { d.comments[0].card_id = 99; }, /Kommentar ungültig/);
    rejects((d) => { d.comments[0].kind = 'anders'; }, /Kommentar ungültig/);
    rejects((d) => { d.subtasks[0].card_id = 99; }, /Schritt ungültig/);
    rejects((d) => { d.subtask_people[0].person_id = 99; }, /Schritt: unbekannter Verweis/);
    rejects((d) => { d.attachments[0].card_id = 99; }, /Anhang ungültig/);
  });
  test('Doppelte Rubriken-, Tag-, Kartennummern', () => {
    rejects((d) => { d.tags.push({ id: 2, name: 'Dienst' }); }, /doppelte Tags/);
    rejects((d) => { d.rubrics.push({ id: 2, name: 'Listen', icon: 'list', tone: 0 }); }, /doppelte Rubriken/);
    rejects((d) => { d.rubrics[0].tone = 9; }, /Rubrik ungültig/);
    rejects((d) => { d.cards[1].id = 1; }, /doppelte ID/);
  });
  test('Zu große Listen werden abgelehnt', () => rejects((d) => { d.comments = new Array(100001).fill(0); }, /comments fehlt/));
  test('Einstellungen: ungültige Werte werden ignoriert, kaputte Vorlage lehnt ab', () => {
    const d = minimal(); d.settings = [{ key: 'meeting_day', value: { day: 9 } }, { key: 'congregation', value: { name: '' } }];
    const v = validate(d);
    assert.equal(v.meetingDay, null); assert.equal(v.congregation, null);
    rejects((x) => { x.settings = [{ key: 'email_template', value: { head: 1, item: 'b', foot: 'c' } }]; }, /E-Mail-Vorlage/);
  });
  test('Nachfrage-Vorlage: ältere Form wird übernommen, kaputte ignoriert', () => {
    const d = minimal(); d.settings = [{ key: 'followup_template', value: { subject: 'Hi', msg: 'Alt' } }];
    assert.equal(validate(d).followup?.one, 'Alt');
    d.settings = [{ key: 'followup_template', value: { subject: 'x'.repeat(301) } }];
    assert.equal(validate(d).followup, null);
  });
});

describe('Dateinamen der Sicherungen', () => {
  test('Nur eigene Namen sind erlaubt (kein Pfad, keine Endungen)', () => {
    for (const ok of ['theotask-2026-12-10T03-00-00.zip', 'vor-import-2026-12-10T03-00-00.zip']) assert.match(ok, BACKUP_NAME);
    for (const no of ['../etc/passwd', 'theotask-2026-12-10.zip', 'theotask-2026-12-10T03-00-00.zip.part', 'x/theotask-2026-12-10T03-00-00.zip', 'fremd-2026-12-10T03-00-00.zip']) assert.doesNotMatch(no, BACKUP_NAME);
  });
});
