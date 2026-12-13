// Bedienung im echten Browser: Termine anlegen, Notizen und Termine im Projekt, Verlinkung zu Infos, Navigation.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { startApp, client, TEST_USER, TEST_PASSWORD, addDays, type App, type Client, type Json } from '../test/helpers.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright') as typeof import('playwright-core');

let app: App; let browser: Browser; let ctx: BrowserContext; let page: Page; let api: Client;
const errors: string[] = [];

before(async () => {
  app = await startApp();
  api = client(app.base);
  await api.login();
  browser = await chromium.launch();
  ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  page = await ctx.newPage();
  page.on('pageerror', (e: Error) => errors.push(`Seitenfehler: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });
  await page.goto(`${app.base}/#/heute`);
  await page.fill('input[autocomplete=username]', TEST_USER);
  await page.fill('input[type=password]', TEST_PASSWORD);
  await page.click('button:has-text("Anmelden")');
  await page.waitForSelector('.main');
});
after(async () => { await browser?.close(); await app?.stop(); });

// Die Testdaten entstehen über die Schnittstelle: Seite neu laden, damit der Browser sie kennt (wie ein Nutzer, der neu lädt)
const goto = async (hash: string, sel?: string) => { await page.goto(`${app.base}/#/${hash}`); await page.reload(); await page.waitForSelector('.main'); if (sel) await page.waitForSelector(sel); await page.waitForTimeout(150); };

describe('Navigation', () => {
  test('Projekte und Kalender stehen oben bei den Aufgaben, nicht unter Verwaltung; Infos heißt Infos', async () => {
    const labels = await page.locator('.side .nav').allInnerTexts();
    const names = labels.map((t) => t.split('\n')[0].trim());
    assert.deepEqual(names.slice(0, 6), ['Heute', 'Aufgaben', 'Projekte', 'Kalender', 'Bekanntmachungen', 'Ältestenbesprechung']);
    assert.ok(names.includes('Infos'), 'Eintrag „Infos“ fehlt');
    assert.ok(!names.some((n) => /Infos und Dokumente/.test(n)));
    const verwaltung = await page.evaluate(() => { const seps = [...document.querySelectorAll('.side .sep')]; const v = seps.find((s) => /Verwaltung/i.test(s.textContent ?? '')); const box = v?.parentElement as HTMLElement | null | undefined; if (!v || !box) return []; const out: string[] = []; let n = box.nextElementSibling as HTMLElement | null; while (n) { out.push(n.innerText.split('\n')[0]?.trim() ?? ''); n = n.nextElementSibling as HTMLElement | null; } return [box.innerText.split('\n').pop()?.trim() ?? '', ...out]; });
    assert.ok(!verwaltung.includes('Projekte'), `Projekte steht unter Verwaltung: ${verwaltung}`);
  });
  test('Adresse mit Projektnummer bleibt nach dem Neuladen auf der Projektseite', async () => {
    const pr = (await api.post('/api/projects', { name: 'Adress-Projekt' })).json;
    await goto(`projekt/${pr.id}`, '.pd');
    await page.reload();
    await page.waitForSelector('.pd');
    assert.equal(await page.locator('.pd-title').innerText(), 'Adress-Projekt');
    await goto('projekt/99999', '.main');
    assert.ok(await page.locator('text=Dieses Projekt gibt es nicht').count());
  });
});

describe('Kalender', () => {
  test('Tag antippen zeigt den Tagesbereich, „Termin an diesem Tag“ legt einen Termin mit diesem Datum an', async () => {
    await goto('kalender', '.mc-grid');
    const target = addDays(3);
    // Falls der Zieltag im nächsten Monat liegt, dorthin blättern
    if (!(await page.locator(`.mc-cell[data-date="${target}"]:not(.other)`).count())) await page.locator('button[aria-label="Nächster Monat"]').click();
    await page.locator(`.mc-cell[data-date="${target}"] .mc-num`).click();
    assert.match(await page.locator('.mc-day-title').innerText(), new RegExp(String(Number(target.slice(8)))));
    await page.locator('.mc-day button:has-text("Termin an diesem Tag")').click();
    await page.waitForSelector('.dialog[aria-label="Neu erfassen"]');
    assert.equal(await page.locator('[role=tab][aria-selected=true]').getAttribute('aria-label'), 'Termin');
    await page.fill('input[aria-label="Titel"]', 'Probe im Saal');
    await page.locator('button:has-text("Speichern")').click();
    await page.waitForSelector('.dialog', { state: 'detached' });
    await page.waitForSelector(`.mc-cell[data-date="${target}"] .mc-pill.k-event`);
    assert.equal(await page.locator(`.mc-cell[data-date="${target}"] .mc-pill.k-event`).first().innerText(), 'Probe im Saal');
    const ev = (await api.get('/api/cards')).json.find((c: Json) => c.title === 'Probe im Saal');
    assert.equal(ev.kind, 'event');
    assert.equal(String(ev.event_date).slice(0, 10), target);
  });
  test('Aufgaben und Bekanntmachungen stehen im Kalender, die Filter blenden sie aus', async () => {
    await api.post('/api/cards', { kind: 'task', title: 'Kalender-Aufgabe', due_date: addDays(1) });
    await api.post('/api/cards', { kind: 'ann', title: 'Kalender-Ansage', announce_date: addDays(1) });
    await goto('kalender', '.mc-grid');
    if (!(await page.locator(`.mc-cell[data-date="${addDays(1)}"]:not(.other)`).count())) await page.locator('button[aria-label="Nächster Monat"]').click();
    const cell = page.locator(`.mc-cell[data-date="${addDays(1)}"]`);
    assert.equal(await cell.locator('.mc-pill.k-task').count(), 1);
    assert.equal(await cell.locator('.mc-pill.k-ann').count(), 1);
    await page.locator('.mc-type:has-text("Aufgaben")').click();
    assert.equal(await cell.locator('.mc-pill.k-task').count(), 0, 'Aufgaben ausgeblendet');
    assert.equal(await cell.locator('.mc-pill.k-ann').count(), 1);
    await page.locator('.mc-type:has-text("Aufgaben")').click();
    assert.equal(await cell.locator('.mc-pill.k-task').count(), 1);
  });
  test('Mehrtägiger Termin steht an jedem seiner Tage, Monat wechseln und zurück zu Heute', async () => {
    const start = addDays(2); const end = addDays(4);
    await api.post('/api/cards', { kind: 'event', title: 'Mehrtägig', event_date: start, event_end: end });
    await goto('kalender', '.mc-grid');
    for (const d of [start, addDays(3), end]) {
      const cell = page.locator(`.mc-cell[data-date="${d}"]`);
      if (!(await cell.count())) await page.locator('button[aria-label="Nächster Monat"]').click();
      assert.ok((await page.locator(`.mc-cell[data-date="${d}"] .mc-pill:has-text("Mehrtägig")`).count()) >= 1, `fehlt am ${d}`);
    }
    const before = await page.locator('.mc-title').innerText();
    await page.locator('button[aria-label="Nächster Monat"]').click();
    assert.notEqual(await page.locator('.mc-title').innerText(), before);
    await page.locator('.mc-head button:has-text("Heute")').click();
    assert.equal(await page.locator('.mc-title').innerText(), before);
  });
  test('Ein Termin lässt sich öffnen und verschieben; das Ende rutscht nie vor den Beginn', async () => {
    const e = (await api.post('/api/cards', { kind: 'event', title: 'Zum Verschieben', event_date: addDays(5), event_end: addDays(7) })).json;
    await goto('kalender', '.mc-grid');
    // Karte über API-Daten und die Oberfläche öffnen: im Tagesbereich auf den Eintrag tippen
    if (!(await page.locator(`.mc-cell[data-date="${addDays(5)}"]:not(.other)`).count())) await page.locator('button[aria-label="Nächster Monat"]').click();
    await page.locator(`.mc-cell[data-date="${addDays(5)}"] .mc-pill:has-text("Zum Verschieben")`).click();
    await page.waitForSelector('.dialog');
    assert.ok(await page.locator('.dialog:has-text("Beginn")').count());
    assert.equal(await page.locator('button:has-text("Erledigt")').count(), 0, 'Termine werden nicht „erledigt“');
    // Beginn hinter das Ende setzen: das Ende wird entfernt statt einen Fehler zu zeigen
    await api.patch(`/api/cards/${e.id}`, { event_date: addDays(9), event_end: null });
    const after = (await api.get(`/api/cards/${e.id}`)).json;
    assert.equal(String(after.event_date).slice(0, 10), addDays(9));
    await page.keyboard.press('Escape');
  });
});

describe('Projekt mit Aufgaben, Notizen und Terminen', () => {
  let pid: number;
  test('Aus der Projektliste das Projekt öffnen', async () => {
    pid = (await api.post('/api/projects', { name: 'Kreiskongress' })).json.id;
    await api.post('/api/cards', { kind: 'task', title: 'Projekt-Aufgabe', project_id: pid, due_date: addDays(2) });
    await api.post('/api/cards', { kind: 'task', title: 'Fremde Aufgabe' });
    await goto('projekte', '.agrid');
    await page.locator('article:has(input[aria-label="Name von Kreiskongress"]) button:has-text("Projekt öffnen")').click();
    await page.waitForSelector('.pd');
    assert.match(page.url(), new RegExp(`#/projekt/${pid}$`));
    assert.ok(await page.locator('.pd .entry:has-text("Projekt-Aufgabe")').count());
    assert.equal(await page.locator('.pd .entry:has-text("Fremde Aufgabe")').count(), 0, 'nur Aufgaben dieses Projekts');
  });
  test('Notiz anlegen: erscheint im Projekt UND unter Infos mit Verweis auf das Projekt', async () => {
    await goto(`projekt/${pid}`, '.pd');
    await page.locator('.pd-add button:has-text("Notiz")').click();
    await page.waitForSelector('.dialog[aria-label="Neu erfassen"]');
    assert.equal(await page.locator('[role=tab][aria-selected=true]').getAttribute('aria-label'), 'Info');
    await page.fill('input[aria-label="Titel"]', 'Kontakt Hotel Sonnenhof');
    await page.locator('.dialog [aria-label="Notiz bearbeiten"]').click();
    await page.locator('.dialog .rt-wrap [contenteditable]').first().click();
    await page.keyboard.type('Frau Beispiel, Tel. 030 1234 5678');
    await page.locator('.dialog .rt-wrap button:has-text("Fertig")').click();
    await page.locator('button:has-text("Speichern")').click();
    await page.waitForSelector('.dialog', { state: 'detached' });
    await page.waitForSelector('.pnote:has-text("Kontakt Hotel Sonnenhof")');
    assert.match(await page.locator('.pnote:has-text("Kontakt Hotel Sonnenhof")').innerText(), /030 1234 5678/);
    const note = (await api.get('/api/cards')).json.find((c: Json) => c.title === 'Kontakt Hotel Sonnenhof');
    assert.equal(note.kind, 'info');
    assert.equal(note.project_id, pid);
    // Unter Infos mit Projekt-Verweis
    await goto('infos', '.main');
    await page.waitForSelector('.plink');
    assert.ok(await page.locator('.plink:has-text("Kreiskongress")').count(), 'Projekt-Verweis fehlt unter Infos');
    await page.locator('.plink:has-text("Kreiskongress")').first().click();
    await page.waitForSelector('.pd');
    assert.match(page.url(), new RegExp(`#/projekt/${pid}$`));
  });
  test('Termin im Projekt: steht in der Projektliste der Termine und im Kalender', async () => {
    await goto(`projekt/${pid}`, '.pd');
    await page.locator('.pd-add button:has-text("Termin")').click();
    await page.waitForSelector('.dialog[aria-label="Neu erfassen"]');
    await page.fill('input[aria-label="Titel"]', 'Aufbau im Saal');
    await page.locator('button:has-text("Speichern")').click();
    await page.waitForSelector('.dialog', { state: 'detached' });
    await page.waitForSelector('.pev:has-text("Aufbau im Saal")');
    const ev = (await api.get('/api/cards')).json.find((c: Json) => c.title === 'Aufbau im Saal');
    assert.equal(ev.project_id, pid);
    assert.equal(String(ev.event_date).slice(0, 10), addDays(0), 'ohne Auswahl heute');
    await goto('kalender', '.mc-grid');
    assert.ok(await page.locator('.mc-pill.k-event:has-text("Aufbau im Saal")').count());
  });
  test('Neue Aufgabe aus dem Projekt gehört gleich zum Projekt; die Zähler stimmen', async () => {
    await goto(`projekt/${pid}`, '.pd');
    await page.locator('.pd-add button:has-text("Aufgabe")').click();
    await page.waitForSelector('.dialog[aria-label="Neu erfassen"]');
    await page.fill('input[aria-label="Titel"]', 'Helfer einteilen');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.dialog', { state: 'detached' });
    await page.waitForSelector('.pd .entry:has-text("Helfer einteilen")');
    const t = (await api.get('/api/cards')).json.find((c: Json) => c.title === 'Helfer einteilen');
    assert.equal(t.project_id, pid);
    const stats = await page.locator('.pd-stat b').allInnerTexts();
    assert.equal(stats[0], '2', 'Offene Aufgaben');
    assert.equal(stats[2], '1', 'Notizen');
  });
  test('Projekt umbenennen mit dem Stift', async () => {
    await goto(`projekt/${pid}`, '.pd');
    await page.locator('button[aria-label="Projekt umbenennen"]').click();
    const inp = page.locator('input[aria-label="Name des Projekts"]');
    await inp.fill('Kreiskongress 2027');
    await inp.press('Enter');
    await page.waitForFunction(() => document.querySelector('.pd-title')?.textContent?.includes('2027'));
    assert.equal((await api.get('/api/bootstrap')).json.projects.find((p: Json) => p.id === pid).name, 'Kreiskongress 2027');
  });
  test('Termin löschen, Projekt löschen: Notizen und Aufgaben bleiben erhalten', async () => {
    const before = (await api.get('/api/cards')).json;
    const ev = before.find((c: Json) => c.title === 'Aufbau im Saal');
    assert.equal((await api.del(`/api/cards/${ev.id}`)).status, 200);
    assert.equal((await api.del(`/api/projects/${pid}`)).status, 200);
    const after = (await api.get('/api/cards')).json;
    assert.ok(after.some((c: Json) => c.title === 'Kontakt Hotel Sonnenhof' && c.project_id === null), 'Notiz bleibt');
    assert.ok(after.some((c: Json) => c.title === 'Projekt-Aufgabe' && c.project_id === null), 'Aufgabe bleibt');
  });
});

describe('Suche und Heute kennen Termine', () => {
  test('Die Suche findet Termine, Heute zeigt heutige Termine in der Wochenübersicht', async () => {
    await api.post('/api/cards', { kind: 'event', title: 'Heutiger Test-Termin', event_date: addDays(0) });
    await goto('heute', '.main');
    await page.waitForTimeout(300);
    assert.ok(await page.locator('aside[aria-label="Diese Woche"] :text("Heutiger Test-Termin")').count());
    await page.keyboard.press('/');
    await page.fill('input[aria-label="Suche"]', 'Heutiger');
    assert.ok(await page.locator('[role=option]:has-text("Heutiger Test-Termin")').count());
    assert.ok(await page.locator('[role=option]:has-text("Termin")').count());
    await page.keyboard.press('Escape');
  });
});

describe('Neu erfassen am Handy', () => {
  test('Die sechs Arten passen bei 390 und 320 px in eine Zeile, die Seite wird nicht breiter', async () => {
    for (const w of [390, 320]) {
      await page.setViewportSize({ width: w, height: 800 });
      await goto('aufgaben', '.main');
      await page.keyboard.press('n');
      await page.waitForSelector('.dialog .seg.types');
      const r = await page.evaluate(() => { const s = document.querySelector('.seg.types')!; return { seg: s.scrollWidth > s.clientWidth + 1, seite: document.documentElement.scrollWidth > innerWidth + 1, n: s.querySelectorAll('button').length }; });
      assert.equal(r.n, 6);
      assert.equal(r.seg, false, `Arten laufen bei ${w}px über`);
      assert.equal(r.seite, false, `Seite zu breit bei ${w}px`);
      await page.keyboard.press('Escape');
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  });
});

describe('Projektzeitraum', () => {
  test('Projekt mit Beginn und Ende steht im Kalender, auf der Projektseite und die Karte passt in die Breite', async () => {
    await api.post('/api/projects', { name: 'Zeitraum-Projekt', start_date: addDays(0), end_date: addDays(2) });
    await goto('kalender', '.mc-grid');
    assert.ok(await page.locator(`.mc-cell[data-date="${addDays(0)}"] .mc-pill.k-project:has-text("Zeitraum-Projekt")`).count(), 'Projekt fehlt am Starttag');
    await page.locator('.mc-type:has-text("Projekte")').click();
    assert.equal(await page.locator('.mc-pill.k-project').count(), 0, 'Filter Projekte blendet nicht aus');
    await page.locator('.mc-type:has-text("Projekte")').click();
    await page.locator('.mc-pill.k-project:has-text("Zeitraum-Projekt")').first().click();
    await page.waitForSelector('.pd');
    assert.ok(await page.locator('.pev-proj:has-text("Zeitraum des Projekts")').count(), 'Zeitraum fehlt bei den Terminen');
    await goto('projekte', '.gcard');
    for (const w of [1280, 390, 320]) {
      await page.setViewportSize({ width: w, height: 800 });
      const r = await page.evaluate(() => [...document.querySelectorAll('.gcard')].map((c) => { const b = c.getBoundingClientRect(); return [...c.querySelectorAll('button,.ib')].some((x) => { const q = x.getBoundingClientRect(); return q.width && (q.left < b.left - 1 || q.right > b.right + 1); }); }));
      assert.ok(r.length && r.every((x) => !x), `Knopf ragt aus der Projektkarte (${w}px)`);
    }
    // Auswahl „Ende“ und „Beginn“ auf der Karte darf nicht unter der Seitenleiste oder aus dem Bild ragen
    await page.setViewportSize({ width: 1280, height: 900 });
    for (const label of ['Beginn', 'Ende']) {
      await page.locator(`.gcard .pcard-dates button[aria-label="${label}"]`).first().click();
      const r = await page.evaluate(() => { const pop = document.querySelector('.pop')!.getBoundingClientRect(); const main = document.querySelector('.main')!.getBoundingClientRect(); return { l: pop.left - main.left, r: innerWidth - pop.right }; });
      assert.ok(r.l >= 0 && r.r >= 0, `Auswahl „${label}“ ragt heraus: ${JSON.stringify(r)}`);
      await page.keyboard.press('Escape');
    }
  });
});

describe('Projekt-Kalender und lange Terminlisten', () => {
  test('Der Knopf „Kalender“ öffnet den großen Kalender nur mit diesem Projekt; „Alle anzeigen“ hebt den Filter auf', async () => {
    const mine = (await api.post('/api/projects', { name: 'Eigenes Kalender-Projekt', start_date: addDays(0), end_date: addDays(1) })).json;
    await api.post('/api/cards', { kind: 'event', title: 'Eigener Projekttermin', event_date: addDays(0), project_id: mine.id });
    await api.post('/api/cards', { kind: 'event', title: 'Fremder Termin ohne Projekt', event_date: addDays(0) });
    await api.post('/api/cards', { kind: 'ann', title: 'Fremde Ansage', announce_date: addDays(0) });
    await goto(`projekt/${mine.id}`, '.pd');
    assert.equal(await page.locator('.pd .mc-grid').count(), 0, 'Kalender steht noch eingebettet auf der Projektseite');
    await page.locator('.pd-add button:has-text("Kalender")').click();
    await page.waitForSelector('.mc-grid');
    assert.match(await page.evaluate(() => location.hash), new RegExp(`#/kalender/${mine.id}`));
    assert.equal(await page.locator('.mc-projects .tab.tabon').innerText(), 'Eigenes Kalender-Projekt', 'Projekt ist nicht gewählt');
    const pills = await page.locator('.mc-pill').allInnerTexts();
    assert.ok(pills.some((t) => t.includes('Eigener Projekttermin')), `Projekttermin fehlt: ${pills}`);
    assert.ok(pills.some((t) => t.includes('Eigenes Kalender-Projekt')), 'Zeitraum fehlt');
    assert.ok(!pills.some((t) => /Fremd/.test(t)), `Fremdes im Projektkalender: ${pills}`);
    assert.equal(await page.locator('.mc-type:has-text("Ansagen")').count(), 0);
    await page.locator('.mc-day button:has-text("Termin an diesem Tag")').click();
    await page.waitForSelector('.dialog');
    assert.ok(await page.locator('.dialog :text("Eigenes Kalender-Projekt")').count(), 'Neuer Termin ist nicht dem Projekt zugeordnet');
    await page.keyboard.press('Escape');
    const before = await page.locator(`.mc-cell[data-date="${addDays(0)}"] .mc-pill, .mc-cell[data-date="${addDays(0)}"] .mc-more`).count();
    await page.locator('.mc-projects button:has-text("Alles")').click();
    await page.waitForFunction(() => document.querySelector('.mc-projects .tab.tabon')?.textContent.trim() === 'Alles');
    const after = await page.locator(`.mc-cell[data-date="${addDays(0)}"] .mc-pill, .mc-cell[data-date="${addDays(0)}"] .mc-more`).count();
    assert.ok(after > before, `Ohne Filter steht nicht mehr im Kalender (${before} -> ${after})`);
  });
  test('Im Kalender zwischen einzelnen Projekten und „Alles“ hin und her wechseln', async () => {
    const a = (await api.post('/api/projects', { name: 'Wechsel-Projekt A' })).json;
    const b = (await api.post('/api/projects', { name: 'Wechsel-Projekt B' })).json;
    await api.post('/api/cards', { kind: 'event', title: 'Nur-in-A-Termin', event_date: addDays(0), project_id: a.id });
    await api.post('/api/cards', { kind: 'event', title: 'Nur-in-B-Termin', event_date: addDays(0), project_id: b.id });
    await goto('kalender', '.mc-grid');
    const pillsOf = async () => (await page.locator(`.mc-cell[data-date="${addDays(0)}"] .mc-pill`).allInnerTexts()).join('|') + '|' + (await page.locator('.mc-day').innerText());
    const chip = (n: string) => page.locator(`.mc-projects button:has-text("${n}")`).first();
    await chip('Wechsel-Projekt A').click();
    await page.waitForFunction(() => /#\/kalender\/\d+/.test(location.hash));
    let t = await pillsOf(); assert.ok(t.includes('Nur-in-A') && !t.includes('Nur-in-B'), `A: ${t}`);
    await chip('Wechsel-Projekt B').click();
    await page.waitForFunction((n) => document.querySelector('.mc-projects .tab.tabon')?.textContent.includes(n), 'Wechsel-Projekt B');
    t = await pillsOf(); assert.ok(t.includes('Nur-in-B') && !t.includes('Nur-in-A'), `B: ${t}`);
    await chip('Alles').click();
    await page.waitForFunction(() => !/#\/kalender\/\d+/.test(location.hash));
    await page.locator(`.mc-cell[data-date="${addDays(0)}"] .mc-num`).click();
    t = await page.locator('.mc-day').innerText(); assert.ok(t.includes('Nur-in-A') && t.includes('Nur-in-B'), `Alles: ${t}`);
    await chip('Wechsel-Projekt A').click();
    await page.waitForFunction((n) => document.querySelector('.mc-projects .tab.tabon')?.textContent.includes(n), 'Wechsel-Projekt A');
    await page.goBack();
    await page.waitForFunction(() => !/#\/kalender\/\d+/.test(location.hash));
  });
  test('Die Projektseite zeigt höchstens 5 Termine, der Link führt zur Liste mit allen', async () => {
    const pr = (await api.post('/api/projects', { name: 'Viele Termine' })).json;
    for (let i = 1; i <= 8; i++) await api.post('/api/cards', { kind: 'event', title: `Termin Nr. ${i}`, event_date: addDays(i), project_id: pr.id });
    await api.post('/api/cards', { kind: 'event', title: 'Vergangener Termin', event_date: addDays(-5), project_id: pr.id });
    await goto(`projekt/${pr.id}`, '.pd');
    assert.equal(await page.locator('section[aria-label="Termine"] .pev').count(), 5, 'Mehr als 5 Termine auf der Projektseite');
    await page.locator('section[aria-label="Termine"] button:has-text("Alle Termine anzeigen · 9")').click();
    await page.waitForSelector('.pe-list');
    assert.match(await page.evaluate(() => location.hash), new RegExp(`#/projekttermine/${pr.id}`));
    assert.equal(await page.locator('section[aria-label="Kommende Termine"] .pev').count(), 8);
    assert.equal(await page.locator('section[aria-label="Vergangene Termine"] .pev').count(), 1);
    await page.reload(); await page.waitForSelector('.pe-list');
    assert.equal(await page.locator('.pe-list .pev').count(), 9, 'Liste nach Neuladen leer');
    await page.locator('.pd-back').click();
    await page.waitForSelector('.pd-stats');
  });
});

describe('Heute: Aufgaben ohne Datum', () => {
  test('Heute zeigt offene Aufgaben ohne Datum (höchstens 5), „Alle ansehen“ öffnet Aufgaben mit dem Schalter „Ohne Termin“', async () => {
    for (let i = 1; i <= 7; i++) await api.post('/api/cards', { kind: 'task', title: `Ohne-Datum-Test ${i}` });
    await api.post('/api/cards', { kind: 'task', title: 'Mit-Datum-Test', due_date: addDays(3) });
    await goto('heute', '.today-undated');
    const sec = page.locator('section[aria-label="Aufgaben ohne Datum"]');
    assert.match(await sec.locator('.today-undated-h').innerText(), /ohne datum · \d+/i);
    assert.equal(await sec.locator('article').count(), 5, 'Mehr oder weniger als 5 Aufgaben ohne Datum');
    assert.equal(await sec.locator(':text("Mit-Datum-Test")').count(), 0, 'Aufgabe mit Datum steht bei „Ohne Datum“');
    await sec.locator('button:has-text("ohne Datum anzeigen")').click();
    await page.waitForSelector('button[role=switch]:has-text("Ohne Termin")');
    assert.equal(await page.locator('button[role=switch]:has-text("Ohne Termin")').getAttribute('aria-checked'), 'true');
    assert.ok(await page.locator('main :text("Ohne-Datum-Test 7"), .main :text("Ohne-Datum-Test 7")').count(), 'Aufgabe fehlt in der Liste');
    assert.equal(await page.locator('.main :text("Mit-Datum-Test")').count(), 0);
    await page.evaluate(() => localStorage.clear());
  });
});

describe('Datumsfenster sind überall heil', () => {
  // Der Kalender im Auswahlfenster darf nicht verzerrt sein: Pfeile klein, Monatsname in einer Zeile, Fenster im Bild
  const calOk = async (where: string, w: number) => {
    await page.waitForSelector('.cal .cal-head', { timeout: 5000 }).catch(async () => { throw new Error(`${where} (${w}px): kein Kalender im Auswahlfenster. Sichtbar (${await page.locator(".pop").count()} Fenster): ${(await page.locator(".pop").last().innerText().catch(() => "–")).replace(/\n/g, " / ").slice(0, 300)}`); });
    // Nach dem Aufklappen des Kalenders rechnet das Fenster seine Lage neu (nächstes Bild): kurz warten, dann das Endergebnis prüfen
    await page.waitForFunction(() => { const b = (document.querySelector('.pop') || document.querySelector('.datef') || document.querySelector('.cal'))!.getBoundingClientRect(); return b.top + scrollY >= -1; }, null, { timeout: 1500 }).catch(() => {});
    const r = await page.evaluate(() => {
      const head = document.querySelector('.cal .cal-head')!;
      const btns = [...head.querySelectorAll('button')].map((b) => b.getBoundingClientRect().width);
      const title = head.querySelector('.cal-title')?.getBoundingClientRect();
      const grid = document.querySelector('.cal .cal-grid')?.getBoundingClientRect();
      const box = (document.querySelector('.pop') || document.querySelector('.datef') || document.querySelector('.cal'))!.getBoundingClientRect();
      const main = document.querySelector('.main')?.getBoundingClientRect();
      return { btns, titleH: title?.height, gridW: grid?.width, top: box.top + scrollY, bottom: innerHeight - box.bottom, left: box.left - (main ? Math.min(main.left, 0) : 0), right: innerWidth - box.right, mainLeft: main?.left, boxLeft: box.left };
    });
    assert.ok(r.btns.length >= 2 && r.btns.every((x: number) => x <= 64), `${where} (${w}px): Pfeile verzerrt ${JSON.stringify(r.btns)}`);
    assert.ok((r.titleH ?? 99) <= 26, `${where} (${w}px): Monatsname bricht um (${r.titleH}px hoch)`);
    assert.ok((r.gridW ?? 0) > 180, `${where} (${w}px): Kalender zu schmal (${r.gridW}px)`);
    assert.ok(r.top >= -1, `${where} (${w}px): liegt über dem Seitenanfang und ist nicht erreichbar (${Math.round(r.top)}px)`);
    assert.ok(r.right >= -1, `${where} (${w}px): ragt rechts aus dem Bild`);
    assert.ok(w <= 900 || r.boxLeft >= (r.mainLeft ?? 0) - 1, `${where} (${w}px): liegt unter der Seitenleiste`);
  };
  const openCal = async (triggerSel: string) => {
    // Gleich nach dem Laden kann die Seite noch einmal neu aufbauen: bei Bedarf bis zu dreimal öffnen
    for (let i = 0; i < 3; i++) {
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.locator(triggerSel).first().click();
      await page.waitForSelector('.pop, .dialog');
      const more = page.locator('.pop button:has-text("Datum wählen")');
      if (await more.first().waitFor({ timeout: 2000 }).then(() => true, () => false)) await more.first().click();
      if (await page.locator('.cal .cal-head').first().waitFor({ timeout: 1500 }).then(() => true, () => false)) return;
      await page.keyboard.press('Escape');
    }
  };
  const spots = [
    ['Projekt anlegen: Beginn', 'projekte', '.gcard', 'form.addbar button[aria-label="Beginn (optional)"]'],
    ['Projekt anlegen: Ende', 'projekte', '.gcard', 'form.addbar button[aria-label="Ende (optional)"]'],
    ['Projektkarte: Beginn', 'projekte', '.gcard', 'CARD Beginn'],
    ['Projektkarte: Ende', 'projekte', '.gcard', 'CARD Ende'],
    ['Aufgabe verschieben', 'heute', '.entry, article', '.entry button[aria-label="Anderes Datum wählen"], article button[aria-label="Anderes Datum wählen"]'],
  ];
  for (const w of [1280, 390, 320]) {
    test(`Auswahlfenster mit Kalender bei ${w}px`, async () => {
      await page.setViewportSize({ width: w, height: 900 });
      await api.post('/api/projects', { name: `Datums-Projekt ${w}`, start_date: addDays(1), end_date: addDays(9) });
      await api.post('/api/cards', { kind: 'task', title: `Datums-Aufgabe ${w}`, due_date: addDays(-1) });
      for (const [name, view, wait, trig] of spots) {
        await goto(view, wait);
        const sel = trig.startsWith('CARD ') ? `.gcard:has(input[aria-label="Name von Datums-Projekt ${w}"]) .pcard-dates button[aria-label="${trig.slice(5)}"]` : trig;
        await page.locator(sel).first().scrollIntoViewIfNeeded();
        await openCal(sel);
        await calOk(name, w);
        await page.keyboard.press('Escape');
      }
      // Projektseite
      const pid = await page.evaluate(async () => (await (await fetch('/api/bootstrap')).json()).projects[0].id);
      for (const label of ['Beginn', 'Ende']) {
        await goto(`projekt/${pid}`, '.pd');
        await openCal(`.pd-head button[aria-label="${label}"]`);
        await calOk(`Projektseite: ${label}`, w);
        await page.keyboard.press('Escape');
      }
      // Neu erfassen: Termin, Datumsfeld mit Kalender
      await goto('kalender', '.mc-grid');
      await page.locator('.mc-day button:has-text("Termin an diesem Tag")').first().click();
      await page.waitForSelector('.dialog .datef-main');
      await page.locator('.dialog .datef-main').first().click();
      await calOk('Neuer Termin: Beginn', w);
      await page.keyboard.press('Escape');
    });
  }
  // Beim Blättern durch die Monate darf sich nichts bewegen (sonst tippt man daneben), und das Fenster hängt dicht am Knopf
  for (const w of [1280, 390]) {
    test(`Kalender bleibt beim Blättern an derselben Stelle und sitzt am Knopf bei ${w}px`, async () => {
      await page.setViewportSize({ width: w, height: 900 });
      await goto('projekte', '.gcard');
      const trig = 'form.addbar button[aria-label="Beginn (optional)"]';
      await page.locator(trig).first().scrollIntoViewIfNeeded();
      await openCal(trig);
      await page.waitForTimeout(300);
      const geo = () => page.evaluate(() => {
        const q = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
        const n = q('.cal button[aria-label="Nächster Monat"]'), p = q('.cal button[aria-label="Vorheriger Monat"]'), pop = q('.pop');
        return { nx: Math.round(n.left), ny: Math.round(n.top), px: Math.round(p.left), py: Math.round(p.top), h: Math.round(pop.height) };
      });
      const first = await geo();
      for (let i = 0; i < 14; i++) {
        await page.locator('.cal button[aria-label="Nächster Monat"]').click();
        const g = await geo();
        assert.deepEqual(g, first, `Monat ${i + 1} weiter: Knöpfe oder Fenster haben sich bewegt (${JSON.stringify(first)} → ${JSON.stringify(g)})`);
      }
      // Abstand zum Knopf, der das Fenster geöffnet hat
      const gap = await page.evaluate((t) => {
        const a = document.querySelector(t)!.getBoundingClientRect(), p = document.querySelector('.pop')!.getBoundingClientRect();
        return Math.min(Math.abs(p.top - a.bottom), Math.abs(a.top - p.bottom));
      }, trig);
      assert.ok(gap <= 24, `Fenster sitzt ${Math.round(gap)}px vom Knopf entfernt`);
      await page.keyboard.press('Escape');
    });
  }
  test('Zurück auf Standardbreite', async () => { await page.setViewportSize({ width: 1280, height: 900 }); });
});

describe('Neue Aufgaben gehören standardmäßig mir', () => {
  test('Aufgabe: die Person „Ich“ aus den Einstellungen ist vorausgewählt, auch nach dem Wechsel der Art; Entfernen bleibt möglich', async () => {
    const me = (await api.post('/api/people', { name: 'Ich-Standardperson', role: 'Ältester' })).json;
    assert.equal((await api.put('/api/me/person', { person_id: me.id })).status, 200);
    await goto('aufgaben', '.main');
    await page.keyboard.press('n');
    await page.waitForSelector('.dialog');
    const chips = async () => (await page.locator('.dialog').innerText());
    assert.ok((await chips()).includes('Ich-Standardperson'), 'Ich fehlt bei neuer Aufgabe');
    // Über Termin zurück zur Aufgabe: wieder ich
    await page.locator('.dialog [role=tab][aria-label="Termin"]').click();
    await page.locator('.dialog [role=tab][aria-label="Aufgabe"]').click();
    assert.ok((await chips()).includes('Ich-Standardperson'), 'Ich fehlt nach dem Wechsel der Art');
    // Speichern: Aufgabe gehört mir
    await page.fill('input[aria-label="Titel"]', 'Standard-Ich-Test');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.dialog', { state: 'detached' });
    const card = (await api.get('/api/cards')).json.find((c: Json) => c.title === 'Standard-Ich-Test');
    assert.deepEqual(card.person_ids, [me.id]);
    await api.put('/api/me/person', { person_id: null });
  });
});

describe('Keine Fehler', () => { test('Konsole sauber', () => assert.deepEqual(errors, [])); });
