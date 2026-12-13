// Layout-Test im echten Browser: in sechs Bildschirmbreiten alle Seiten öffnen und prüfen, dass nichts überläuft.
// Fängt Fehler wie "Text ragt aus der Kachel", "Seite wird breiter als der Bildschirm", "Fenster liegt außerhalb des Bildes".
// Braucht Playwright mit Chromium (im Container vorhanden). Ohne Browser wird NICHT still übersprungen, sondern laut abgebrochen,
// außer man setzt LAYOUT_TEST=skip (siehe scripts/check.sh und CLAUDE.md).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { Browser, BrowserContext, BrowserType, Page } from 'playwright-core';
import { startApp, client, TEST_USER, TEST_PASSWORD, addDays, type App } from '../test/helpers.ts';

const require = createRequire(import.meta.url);
let chromium: BrowserType;
try { ({ chromium } = require('playwright') as typeof import('playwright-core')); } catch { throw new Error('Playwright ist nicht installiert. Der Layout-Test braucht einen Browser (siehe CLAUDE.md).'); }

const WIDTHS: [number, number, boolean][] = [[1440, 900, false], [1024, 768, false], [820, 1100, true], [390, 844, true], [375, 812, true], [320, 640, true]];
const VIEWS = ['heute', 'aufgaben', 'projekte', 'kalender', 'ann', 'agenda', 'themen', 'infos', 'archiv', 'personen', 'vorlage', 'sicherung', 'konto'];
let projectId: number; // Projektseite wird mit der echten Nummer geprüft

let app: App; let browser: Browser;

before(async () => {
  app = await startApp();
  const api = client(app.base);
  await api.login();
  // Viele Personen, lange Namen und Titel, Schritte, Anhang: so wie es im Alltag wird
  const names = ['Alexander-Maximilian', 'Bernd', 'Christian', 'Dave', 'Hermann', 'Holger', 'Leah', 'Max', 'Ralf', 'Steffen', 'Uwe', 'Wolfgang', 'Zacharias'];
  const people = [];
  for (const n of names) people.push((await api.post('/api/people', { name: n, role: n === 'Uwe' ? 'DAG' : n === 'Zacharias' ? 'Verkündiger' : 'Ältester' })).json);
  const pr = (await api.post('/api/projects', { name: 'Ein Projekt mit einem sehr langen Namen für den Test', start_date: addDays(1), end_date: addDays(20) })).json;
  projectId = pr.id;
  const long = 'Gespräch mit Familie Mustermann-Beispielhausen wegen des Besuchs im Altenheim vorbereiten und Termine abstimmen';
  const t1 = (await api.post('/api/cards', { kind: 'task', title: long, note: '<p>Eine <b>Notiz</b> mit Text.</p>', person_ids: [people[0].id, people[1].id, people[2].id, people[3].id], due_date: addDays(-2), project_id: pr.id })).json;
  await api.post(`/api/cards/${t1.id}/subtasks`, { title: 'Erster Schritt mit einem ziemlich langen Titel, der umbrechen muss', person_ids: [people[1].id] });
  await api.post(`/api/cards/${t1.id}/subtasks`, { title: 'Zweiter', person_ids: [people[2].id] });
  await api.post('/api/cards', { kind: 'task', title: 'Heute fällig', person_ids: [people[0].id], due_date: addDays(0) });
  await api.post('/api/cards', { kind: 'task', title: 'Ohne Termin', person_ids: [people[4].id], confidential: true });
  await api.post('/api/cards', { kind: 'task', title: 'Nachgefragt bei jemand anderem', person_ids: [people[5].id], due_date: addDays(0), status: 'gefragt' });
  await api.post('/api/cards', { kind: 'ann', title: 'Bekanntmachung mit sehr langem Titel zur Prüfung des Umbruchs in den Listen', announce_date: addDays(1) });
  await api.post('/api/cards', { kind: 'agenda', title: 'Besprechungspunkt', ref: 'sfg Kap. 1 Abs. 3' });
  await api.post('/api/cards', { kind: 'article', title: 'Artikel', url: 'https://wol.jw.org/de/beispiel' });
  await api.post('/api/cards', { kind: 'info', title: 'Zugang Videokonferenz', confidential: true });
  // Kalender und Projektseite: viele Einträge an einem Tag, mehrtägiger Termin mit langem Titel, Notizen mit Kontaktdaten
  for (let i = 0; i < 6; i++) await api.post('/api/cards', { kind: 'event', title: `Termin Nummer ${i + 1} mit einem recht langen Titel`, event_date: addDays(2), project_id: pr.id });
  await api.post('/api/cards', { kind: 'event', title: 'Kreiskongress mit langem Namen über mehrere Tage', event_date: addDays(4), event_end: addDays(6) });
  await api.post('/api/cards', { kind: 'event', title: 'Vergangener Termin', event_date: addDays(-8), project_id: pr.id });
  await api.post('/api/cards', { kind: 'info', title: 'Kontakt Hotel Sonnenhof mit einem sehr langen Titel zum Umbrechen', note: '<p><b>Frau Beispiel</b><br>Tel. 030 1234 5678<br>sonnenhof@example.org</p><p>Zimmer für 12 Personen reserviert, Anreise Freitag ab 14 Uhr, Abreise Sonntag nach dem Frühstück.</p>', project_id: pr.id });
  await api.post('/api/cards', { kind: 'info', title: 'Absprache Verpflegung', note: 'Mittagessen im Saal.', project_id: pr.id, confidential: true });
  await api.post('/api/cards', { kind: 'task', title: 'Aufgabe im Projekt', person_ids: [people[1].id], due_date: addDays(1), project_id: pr.id });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const fd = new FormData(); fd.append('files', new Blob([png], { type: 'image/png' }), 'a.png'); fd.append('files', new Blob([png], { type: 'image/png' }), 'b.png');
  await api.post(`/api/cards/${t1.id}/attachments`, fd);
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); await app?.stop(); });

// Läuft im Browser: sucht Dinge, die aus ihrem Rahmen ragen oder die Seite verbreitern
const INSPECT = () => {
  const vw = document.documentElement.clientWidth;
  const problems: string[] = [];
  if (document.documentElement.scrollWidth > vw + 1) problems.push(`Seite ist ${document.documentElement.scrollWidth}px breit bei ${vw}px Bildschirm`);
  const visible = (e: Element) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  // bewusst außerhalb des Rahmens: kleine Blasen, Schließen-Knöpfe, Plus-Knopf
  const ALLOWED = '.pchip small,.pjb em,.gal-x,.wkrow > .chip,.tab-plus,.tabbar b,.tabbar,.dlg-x,.pop,.searchclear,.uav,.sr-only,[aria-hidden="true"]';
  const scrolls = (e: Element) => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowX); };
  const BOXES = '.tile,.entry,.card,.pchip,.tab,.chip,.sbtn,.ib,.btn,.gcard,.wkrow,.grp,.otsw,.prow';
  for (const box of document.querySelectorAll(BOXES)) {
    if (!visible(box) || box.closest('.side:not(.open)')) continue;
    const br = box.getBoundingClientRect();
    if (br.left > vw || br.right < 0) continue; // außerhalb des sichtbaren Bereichs (Wischzeile)
    for (const el of box.querySelectorAll('*')) {
      if (!visible(el) || el.matches(ALLOWED) || el.closest(ALLOWED)) continue;
      let p = el.parentElement, clipped = false;
      while (p && p !== box.parentElement) { if (scrolls(p) || getComputedStyle(p).overflowX === 'hidden') clipped = p !== box && true; p = p.parentElement; }
      if (clipped || scrolls(box)) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > br.right + 1.5 || r.left < br.left - 1.5) && el.children.length === 0 && (el.textContent || '').trim()) {
        problems.push(`„${(el.textContent || '').trim().slice(0, 30)}“ ragt aus ${box.className.toString().split(' ')[0] || box.tagName}`);
      }
    }
  }
  return [...new Set(problems)];
};

for (const [W, H, mobile] of WIDTHS) {
  describe(`Bildschirmbreite ${W}px`, () => {
    let ctx: BrowserContext; let page: Page; const errors: string[] = [];
    before(async () => {
      ctx = await browser.newContext({ viewport: { width: W, height: H }, isMobile: mobile, hasTouch: mobile });
      page = await ctx.newPage();
      page.on('pageerror', (e: Error) => errors.push(`Seitenfehler: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
      await page.goto(`${app.base}/#/heute`);
      await page.fill('input[autocomplete=username]', TEST_USER);
      await page.fill('input[type=password]', TEST_PASSWORD);
      await page.click('button:has-text("Anmelden")');
      await page.waitForSelector('.main');
    });
    after(async () => { await ctx?.close(); });

    for (const v of VIEWS) {
      test(`Seite „${v}“: nichts läuft über`, async () => {
        await page.goto(`${app.base}/#/${v}`);
        await page.waitForTimeout(350);
        const problems = await page.evaluate(INSPECT);
        assert.deepEqual(problems, [], problems.join('; '));
      });
    }

    test('Projektseite: nichts läuft über', async () => {
      await page.goto(`${app.base}/#/projekt/${projectId}`);
      await page.waitForSelector('.pd');
      await page.waitForTimeout(300);
      const problems = await page.evaluate(INSPECT);
      assert.deepEqual(problems, [], problems.join('; '));
    });

    test('Kalender: ein Tag mit vielen Einträgen und der Tagesbereich laufen nicht über', async () => {
      await page.goto(`${app.base}/#/kalender`);
      await page.waitForSelector('.mc-grid');
      const cell = page.locator(`.mc-cell[data-date="${addDays(2)}"]`);
      await cell.locator('.mc-num').click();
      await page.waitForTimeout(250);
      const problems = await page.evaluate(INSPECT);
      assert.deepEqual(problems, [], problems.join('; '));
    });

    test('Alle Filter und Schalter auf Aufgaben: Zeile bleibt eine Zeile, nichts läuft über', async () => {
      await page.goto(`${app.base}/#/aufgaben`);
      await page.waitForSelector('.pchip');
      const rows = await page.evaluate(() => new Set([...document.querySelectorAll('.pchip')].map((c) => Math.round(c.getBoundingClientRect().top))).size);
      assert.equal(rows, 1, 'Personen-Knöpfe sind umgebrochen');
      await page.locator('.pchip').nth(1).click();
      await page.locator('.otsw').click();
      const problems = await page.evaluate(INSPECT);
      // Zustand zurücksetzen (Filter werden im Browser gemerkt und würden die folgenden Tests beeinflussen)
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.waitForSelector('.main');
      assert.deepEqual(problems, []);
    });

    test('Eine geöffnete Aufgabe passt in den Bildschirm', async () => {
      await page.goto(`${app.base}/#/aufgaben`);
      await page.waitForSelector('.entry');
      await page.locator('.entry button.entry-title').first().click();
      await page.waitForSelector('.dialog');
      assert.deepEqual(await page.evaluate(INSPECT), []);
      await page.keyboard.press('Escape');
    });

    test('Das Datums-Fenster beim Verschieben liegt komplett im Bild', async () => {
      await page.goto(`${app.base}/#/heute`);
      await page.waitForSelector('.entry-push', { timeout: 5000 });
      const btn = page.locator('.entry-push .popwrap button').first();
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      const box = await page.locator('.pop').first().boundingBox();
      const vw = page.viewportSize()!.width;
      assert.ok(box!.x >= -1 && box!.x + box!.width <= vw + 1, `Fenster ragt seitlich heraus: x=${Math.round(box!.x)} Breite=${Math.round(box!.width)} von ${vw}`);
    });

    test('Keine Fehler in der Konsole', () => assert.deepEqual(errors, []));
  });
}
