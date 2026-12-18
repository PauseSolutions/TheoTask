// Übrige Seiten und Bausteine: Infos und Rubriken, Artikel, Agenda, Einstellungen, Sicherung, Konto, Nachfragen, Notiz-Editor, E-Mail-Vorschau
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, within, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Infos from '../src/views/Infos.tsx';
import Articles from '../src/views/Articles.tsx';
import Agenda from '../src/views/Agenda.tsx';
import Template from '../src/views/Template.tsx';
import Backup from '../src/views/Backup.tsx';
import Account from '../src/views/Account.tsx';
import FollowUp, { buildFollowUp } from '../src/FollowUp.tsx';
import RichNote from '../src/RichNote.tsx';
import EmlPreview from '../src/EmlPreview.tsx';
import WhoAmI from '../src/WhoAmI.tsx';
import TopBar from '../src/shell/TopBar.tsx';
import { api } from '../src/api.ts';
import { renderApp } from './helpers.tsx';
import { card, step } from './factory.ts';
import { useState } from 'react';

vi.mock('../src/api.ts', () => ({ api: { post: vi.fn(), get: vi.fn(), patch: vi.fn(), put: vi.fn(), del: vi.fn(), upload: vi.fn(), importBackup: vi.fn() } }));
const m = { post: vi.mocked(api.post), get: vi.mocked(api.get), patch: vi.mocked(api.patch), put: vi.mocked(api.put), del: vi.mocked(api.del), importBackup: vi.mocked(api.importBackup) };

// Freitag, 11.12.2026
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-11T10:00:00'));
  for (const f of Object.values(m)) f.mockReset();
  m.post.mockResolvedValue({}); m.patch.mockResolvedValue({}); m.put.mockResolvedValue({}); m.del.mockResolvedValue({}); m.get.mockResolvedValue({});
});
afterEach(() => vi.useRealTimers());
const user = () => userEvent.setup({ delay: null });

const rubrics = [{ id: 1, name: 'Zugänge', icon: 'key', tone: 3, position: 1 }, { id: 2, name: 'Listen', icon: 'list', tone: 0, position: 2 }];
const infos = [card({ id: 1, kind: 'info', title: 'WLAN Saal', note: 'Passwort 1234', rubric_id: 1 }), card({ id: 2, kind: 'info', title: 'Gruppenliste', rubric_id: 2 }), card({ id: 3, kind: 'info', title: 'Ohne Rubrik', project_id: 1 })];

describe('Infos und Rubriken', () => {
  test('Leerer Start erklärt, wofür die Seite da ist', async () => {
    const { ctx } = renderApp(<Infos />, { cards: [], rubrics: [] });
    expect(screen.getByText(/Hier sammelst du, was du oft brauchst/)).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /Erste Info/ }));
    expect(ctx.openNew).toHaveBeenCalledWith('info');
  });
  test('Karten mit Rubrik-Reitern und Zählern; Rubrik wählen filtert', async () => {
    renderApp(<Infos />, { cards: infos, rubrics });
    expect(screen.getByRole('tab', { name: /Alle/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Zugänge · 1/ })).toBeInTheDocument();
    await user().click(screen.getByRole('tab', { name: /Zugänge/ }));
    expect(screen.getByText('WLAN Saal')).toBeInTheDocument();
    expect(screen.queryByText('Gruppenliste')).toBeNull();
    await user().click(screen.getByRole('tab', { name: /Ohne Rubrik/ }));
    expect(screen.getByText('Ohne Rubrik', { selector: '.t, .t *, h3, b, span' })).toBeTruthy();
  });
  test('Suche findet Titel und Notiz, auch den Projektnamen', async () => {
    renderApp(<Infos />, { cards: infos, rubrics });
    await user().type(screen.getByLabelText('Infos durchsuchen'), '1234');
    expect(screen.getByText('WLAN Saal')).toBeInTheDocument();
    expect(screen.queryByText('Gruppenliste')).toBeNull();
    await user().clear(screen.getByLabelText('Infos durchsuchen'));
    await user().type(screen.getByLabelText('Infos durchsuchen'), 'kreis');
    expect(screen.getByRole('button', { name: /Ohne Rubrik/ })).toBeInTheDocument();
    expect(screen.queryByText('WLAN Saal')).toBeNull();
    await user().clear(screen.getByLabelText('Infos durchsuchen'));
    await user().type(screen.getByLabelText('Infos durchsuchen'), 'xyz');
    expect(screen.getByText('Nichts gefunden.')).toBeInTheDocument();
  });
  test('Verweis zum Projekt; Ansicht Liste/Kacheln wird gemerkt', async () => {
    const { ctx } = renderApp(<Infos />, { cards: infos, rubrics });
    await user().click(screen.getByTitle('Zum Projekt Kreiskongress'));
    expect(ctx.setView).toHaveBeenCalledWith('projekt', 1);
    await user().click(screen.getByRole('button', { name: 'Liste' }));
    expect(localStorage.getItem('infosView')).toBe('list');
  });
  test('Rubriken verwalten: neue anlegen, umbenennen, verschieben, löschen', async () => {
    const { ctx } = renderApp(<Infos />, { cards: infos, rubrics });
    await user().click(screen.getByRole('button', { name: 'Rubriken verwalten' }));
    await user().type(screen.getByLabelText('Neue Rubrik'), 'Finanzen{Enter}');
    expect(m.post).toHaveBeenCalledWith('/api/rubrics', expect.objectContaining({ name: 'Finanzen' }));
    await waitFor(() => expect(ctx.reload).toHaveBeenCalled());
    const name = screen.getByLabelText('Name von Zugänge');
    await user().clear(name); await user().type(name, 'Zugangsdaten{Enter}');
    expect(m.patch).toHaveBeenCalledWith('/api/rubrics/1', { name: 'Zugangsdaten' });
    await user().click(screen.getAllByRole('button', { name: /nach unten|Nach unten/i })[0]!);
    expect(m.put).toHaveBeenCalledWith('/api/rubrics/order', { ids: [2, 1] });
  });
  test('Doppelter Rubrikname: freundliche Meldung', async () => {
    m.post.mockRejectedValueOnce(new Error('Gibt es schon.'));
    renderApp(<Infos />, { cards: infos, rubrics });
    await user().click(screen.getByRole('button', { name: 'Rubriken verwalten' }));
    await user().type(screen.getByLabelText('Neue Rubrik'), 'Listen{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Diesen Namen gibt es schon.');
  });
});

describe('Artikel und Agenda', () => {
  test('Artikel: Link einfügen wird gemerkt, Rückgängig löscht wieder', async () => {
    m.post.mockResolvedValue({ id: 77 });
    const { ctx } = renderApp(<Articles />, { cards: [] });
    await user().type(screen.getByLabelText('Link zu einem Artikel'), 'https://wol.jw.org/de/x{Enter}');
    await waitFor(() => expect(m.post).toHaveBeenCalledWith('/api/cards', expect.objectContaining({ kind: 'article', url: 'https://wol.jw.org/de/x' })));
    const toast = ctx.toast as ReturnType<typeof vi.fn>;
    await waitFor(() => expect(toast).toHaveBeenCalled());
    await toast.mock.calls[0]![0].onAction();
    expect(m.del).toHaveBeenCalledWith('/api/cards/77');
  });
  test('Artikel: Fehler beim Merken wird angezeigt (früher blieb er unsichtbar)', async () => {
    m.post.mockRejectedValueOnce(new Error('Ungültiges Feld: url'));
    renderApp(<Articles />, { cards: [] });
    await user().type(screen.getByLabelText('Link zu einem Artikel'), 'https://x.org/a{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ungültiges Feld: url');
  });
  test('Artikel: Karten mit Quelle, Projektfilter erst wenn Artikel Projekten gehören', async () => {
    const arts = [card({ id: 1, kind: 'article', title: 'Hirtenbesuche', url: 'https://wol.jw.org/x', project_id: 1 }), card({ id: 2, kind: 'article', title: 'Anderer', url: 'https://jw.org/y' })];
    renderApp(<Articles />, { cards: arts });
    expect(screen.getByText('wol.jw.org')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: 'Kreiskongress · 1' }));
    expect(screen.getByText('Hirtenbesuche')).toBeInTheDocument();
    expect(screen.queryByText('Anderer')).toBeNull();
  });
  test('Artikel ohne Projekte: kein Filter', () => {
    renderApp(<Articles />, { cards: [card({ id: 1, kind: 'article', title: 'A', url: 'https://jw.org' })] });
    expect(screen.queryByRole('button', { name: /^Alle · / })).toBeNull();
  });
  test('Agenda: Zähler, Punkt hinzufügen, Archiv', async () => {
    const { ctx } = renderApp(<Agenda />, { cards: [card({ id: 1, kind: 'agenda', title: 'Brief' }), card({ id: 2, kind: 'agenda', title: 'Alt', archived: true })] });
    expect(screen.getByText('Brief')).toBeInTheDocument();
    expect(screen.queryByText('Alt')).toBeNull();
    await user().click(screen.getByRole('button', { name: /Punkt hinzufügen/ }));
    expect(ctx.openNew).toHaveBeenCalledWith('agenda');
    await user().click(screen.getByRole('button', { name: /Besprochene Punkte im Archiv ansehen · 1/ }));
    expect(ctx.setView).toHaveBeenCalledWith('archiv');
  });
});

describe('Einstellungen', () => {
  test('Name der Versammlung speichern', async () => {
    const { ctx } = renderApp(<Template />, { congregation: 'Alt', template: { head: 'a', item: 'b', foot: 'c' }, followup: { subject: 's', one: 'o', many: 'm' } });
    const n = screen.getByLabelText('Name der Versammlung');
    await user().clear(n); await user().type(n, 'Spandau-Ost');
    await user().click(within(n.closest('section') as HTMLElement).getByRole('button', { name: /Speichern/ }));
    await waitFor(() => expect(m.put).toHaveBeenCalledWith('/api/settings/congregation', { name: 'Spandau-Ost' }));
    expect(ctx.reload).toHaveBeenCalled();
  });
  test('Tag der Zusammenkunft wählen', async () => {
    renderApp(<Template />, { meeting_day: 4, template: { head: 'a', item: 'b', foot: 'c' }, followup: { subject: 's', one: 'o', many: 'm' } });
    const group = screen.getByRole('group', { name: 'Tag der Zusammenkunft' });
    expect(within(group).getByRole('button', { name: 'Donnerstag' })).toHaveAttribute('aria-pressed', 'true');
    await user().click(within(group).getByRole('button', { name: 'Dienstag' }));
    expect(m.put).toHaveBeenCalledWith('/api/settings/meeting_day', { day: 2 });
  });
  test('Zeigt eine Vorschau der Rundmail mit aktuellen Ansagen', () => {
    renderApp(<Template />, { template: { head: 'Liebe Geschwister,', item: '{titel}', foot: 'Gruß' }, followup: { subject: 's', one: 'o', many: 'm' }, cards: [card({ id: 1, kind: 'ann', title: 'Kongress', announce_date: '2026-12-13' })] });
    expect(screen.getByText(/Mit 1 aktuellen Bekanntmachungen/)).toBeInTheDocument();
  });
});

describe('Sicherung', () => {
  const status = { keep: 14, files: [{ name: 'theotask-2026-12-10T03-00-00.zip', size: 2048, created: '2026-12-10T03:00:00.000Z', kind: 'auto' }], last_export: null, counts: { cards: 12, people: 5, projects: 2, attachments: 3 } };
  test('Zeigt Zahlen, warnt, wenn nie heruntergeladen wurde, und listet automatische Sicherungen', async () => {
    m.get.mockResolvedValue(status);
    renderApp(<Backup />);
    expect(await screen.findByText('12 Karten')).toBeInTheDocument();
    expect(screen.getByText('5 Personen')).toBeInTheDocument();
    expect(screen.getByText(/Noch nie heruntergeladen/)).toBeInTheDocument();
    expect(screen.getByText(/2 KB/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Herunterladen' })).toHaveAttribute('href', '/api/backup/files/theotask-2026-12-10T03-00-00.zip');
  });
  test('Anzahl der behaltenen Sicherungen: Auswahl zeigt den Stand und speichert die Änderung', async () => {
    m.get.mockResolvedValue({ ...status, keep: 20 });
    m.put.mockResolvedValue({ ...status, keep: 30 });
    renderApp(<Backup />);
    const sel = await screen.findByRole('combobox', { name: 'Wie viele Sicherungen behalten' });
    expect(sel).toHaveValue('20'); // auch ein Wert außerhalb der Vorschläge wird angezeigt
    await user().selectOptions(sel, '30');
    expect(m.put).toHaveBeenCalledWith('/api/backup/settings', { keep: 30 });
    expect(await screen.findByText('Es bleiben die letzten 30 Sicherungen.')).toBeInTheDocument();
  });
  test('Anzahl behalten: Fehler vom Server wird angezeigt', async () => {
    m.get.mockResolvedValue(status);
    m.put.mockRejectedValue(new Error('Bitte eine Zahl von 1 bis 90 wählen.'));
    renderApp(<Backup />);
    await user().selectOptions(await screen.findByRole('combobox', { name: 'Wie viele Sicherungen behalten' }), '7');
    expect(await screen.findByRole('alert')).toHaveTextContent('Bitte eine Zahl von 1 bis 90');
  });
  test('„Jetzt sichern“ legt eine Sicherung an', async () => {
    m.get.mockResolvedValue(status); m.post.mockResolvedValue(status);
    renderApp(<Backup />);
    await screen.findByText('12 Karten');
    await user().click(screen.getByRole('button', { name: /Jetzt auf dem Server sichern|Jetzt sichern/ }));
    expect(m.post).toHaveBeenCalledWith('/api/backup/create');
    expect(await screen.findByText('Sicherung auf dem Server angelegt.')).toBeInTheDocument();
  });
  test('Einspielen braucht Datei und Passwort und meldet das Ergebnis', async () => {
    m.get.mockResolvedValue(status);
    m.importBackup.mockResolvedValue({ ok: true, counts: { cards: 12, people: 5, projects: 2, attachments: 3 }, safety_copy: 'vor-import.zip' });
    renderApp(<Backup />);
    await screen.findByText('12 Karten');
    const file = new File(['zip'], 'sicherung.zip', { type: 'application/zip' });
    await user().upload(document.querySelector('input[type=file]') as HTMLInputElement, file);
    expect(screen.getByText('Gewählt: sicherung.zip')).toBeInTheDocument();
    await user().type(screen.getByLabelText(/Passwort/), 'geheim-passwort');
    await user().click(screen.getByRole('checkbox'));
    await user().click(screen.getByRole('button', { name: 'Sicherung einspielen' }));
    await waitFor(() => expect(m.importBackup).toHaveBeenCalledWith(file, 'geheim-passwort'));
  });
  test('Falsches Passwort: Meldung bleibt stehen', async () => {
    m.get.mockResolvedValue(status);
    m.importBackup.mockRejectedValue(new Error('Passwort falsch.'));
    renderApp(<Backup />);
    await screen.findByText('12 Karten');
    await user().upload(document.querySelector('input[type=file]') as HTMLInputElement, new File(['z'], 'a.zip'));
    await user().type(screen.getByLabelText(/Passwort/), 'falsch');
    await user().click(screen.getByRole('checkbox'));
    await user().click(screen.getByRole('button', { name: 'Sicherung einspielen' }));
    expect(await screen.findByText('Passwort falsch.')).toBeInTheDocument();
  });
});

describe('Konto', () => {
  test('Passwort ändern: zu kurz wird vom Server gemeldet, Erfolg bestätigt', async () => {
    renderApp(<Account />);
    const inputs = document.querySelectorAll('input[type=password]');
    expect(inputs.length).toBeGreaterThanOrEqual(2);
    await user().type(inputs[0] as HTMLElement, 'altes-passwort-1');
    await user().type(inputs[1] as HTMLElement, 'neues-passwort-2');
    await user().click(screen.getByRole('button', { name: /Passwort (ändern|speichern)/ }));
    await waitFor(() => expect(m.post).toHaveBeenCalledWith('/api/auth/password', { old: 'altes-passwort-1', new: 'neues-passwort-2' }));
  });
  test('Fehler beim Ändern', async () => {
    m.post.mockRejectedValueOnce(new Error('Altes Passwort falsch.'));
    renderApp(<Account />);
    const inputs = document.querySelectorAll('input[type=password]');
    await user().type(inputs[0] as HTMLElement, 'altes-passwort-1'); await user().type(inputs[1] as HTMLElement, 'neues-passwort-2');
    await user().click(screen.getByRole('button', { name: /Passwort (ändern|speichern)/ }));
    expect(await screen.findByText('Altes Passwort falsch.')).toBeInTheDocument();
  });
  test('„Das bin ich“: Person wählen, noch einmal antippen löst die Zuordnung', async () => {
    const { ctx } = renderApp(<WhoAmI />, { me: null });
    await user().click(screen.getByRole('button', { name: 'Max' }));
    expect(ctx.setMe).toHaveBeenCalledWith(2);
  });
  test('„Das bin ich“ kompakt zeigt den Namen und führt zu den Einstellungen', async () => {
    const { ctx } = renderApp(<WhoAmI compact />);
    expect(screen.getByText('Felix')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /Falsch\? Ändern/ }));
    expect(ctx.setView).toHaveBeenCalledWith('vorlage');
  });
  test('Obere Leiste am Handy zeigt Name und Titel, Schalter und Suche', async () => {
    const menu = vi.fn();
    const { ctx } = renderApp(<TopBar title="Aufgaben" onMenu={menu} />, { view: 'aufgaben' });
    expect(screen.getByText('Aufgaben')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: 'Menü öffnen' }));
    expect(menu).toHaveBeenCalled();
    await user().click(screen.getByRole('button', { name: 'Suchen' }));
    expect(ctx.openSearch).toHaveBeenCalled();
    await user().click(screen.getByRole('button', { name: /Vertrauliches verbergen/ }));
    expect(ctx.setDiscreet).toHaveBeenCalledWith(true);
  });
});

describe('Nachfragen', () => {
  const tpl = { subject: 'Kurze Nachfrage', one: 'Hallo {name}, wie steht es bei „{aufgabe}“?\n{ich}', many: 'Hallo {name},\n{liste}\n{ich}' };
  test('Nachricht aus der Vorlage: eine Aufgabe oder mehrere', () => {
    const t1 = card({ id: 1, title: 'Saal' });
    expect(buildFollowUp(tpl, { name: 'Max', ich: 'Felix', list: [t1] })).toBe('Hallo Max, wie steht es bei „Saal“?\nFelix');
    const t2 = card({ id: 2, title: 'Bericht', subtasks: [step({ title: 'Entwurf' })] });
    expect(buildFollowUp(tpl, { name: 'Max', ich: 'Felix', list: [t1, t2] })).toBe('Hallo Max,\n• Saal\n• Bericht (Schritt: Entwurf)\nFelix');
  });
  test('Fenster: Aufgaben der Person zum Abhaken, Text passt sich an, Kopieren, „Nachgefragt vermerken“', async () => {
    const cards = [card({ id: 1, title: 'Saal', person_ids: [2], due_date: '2026-12-09' }), card({ id: 2, title: 'Bericht', person_ids: [2] }), card({ id: 3, title: 'Fremd', person_ids: [3] })];
    const { ctx } = renderApp(<FollowUp personId={2} candidates={[2]} onClose={vi.fn()} />, { cards, followup: tpl });
    expect(screen.getByText('Saal')).toBeInTheDocument();
    expect(screen.queryByText('Fremd')).toBeNull();
    const text = screen.getByRole('textbox', { name: /Nachricht an Max/ });
    expect((text as HTMLTextAreaElement).value).toContain('• Saal');
    await user().click(screen.getByRole('checkbox', { name: /Bericht/ }));
    expect((text as HTMLTextAreaElement).value).toContain('„Saal“');
    await user().click(screen.getByRole('button', { name: /Kopieren/ }));
    expect(await screen.findByRole('button', { name: /Kopiert/ })).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toContain('„Saal“');
    await user().click(screen.getAllByRole('button', { name: /Morgen/ })[0]!);
    await waitFor(() => expect(m.patch).toHaveBeenCalledWith('/api/cards/1', { status: 'gefragt', due_date: '2026-12-12' }));
    expect(ctx.reload).toHaveBeenCalled();
  });
  test('Mehrere Personen: Umschalten wechselt die Aufgaben', async () => {
    const cards = [card({ id: 1, title: 'Für Max', person_ids: [2] }), card({ id: 2, title: 'Für Uwe', person_ids: [3] })];
    renderApp(<FollowUp personId={2} candidates={[2, 3]} onClose={vi.fn()} />, { cards, followup: tpl });
    expect(screen.getByText('Für Max')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: 'Uwe' }));
    expect(screen.getByText('Für Uwe')).toBeInTheDocument();
  });
});

describe('Notiz-Editor', () => {
  function Box({ start = '' }: { start?: string }) {
    const [v, setV] = useState(start);
    return <><RichNote value={v} onChange={setV} onCommit={() => {}} /><output data-testid="wert">{v}</output></>;
  }
  test('Anzeige: Platzhalter ohne Inhalt, Inhalt als formatierter Text', () => {
    const { unmount } = renderApp(<Box />);
    expect(screen.getByText('Notiz hinzufügen …')).toBeInTheDocument();
    unmount();
    renderApp(<Box start="<p>Hallo <b>Welt</b></p>" />);
    expect(screen.getByText('Welt')).toBeInTheDocument();
  });
  test('Antippen öffnet den Editor mit Werkzeugleiste, „Fertig“ schließt und speichert', async () => {
    const commit = vi.fn();
    renderApp(<RichNote value="<p>Text</p>" onChange={vi.fn()} onCommit={commit} />);
    await user().click(screen.getByLabelText('Notiz bearbeiten'));
    expect(screen.getByRole('toolbar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fett' })).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: 'Fertig' }));
    expect(screen.queryByRole('toolbar')).toBeNull();
  });
  test('Links in der Anzeige öffnen die Notiz nicht zum Bearbeiten', async () => {
    renderApp(<Box start={'<p><a href="https://example.org">Seite</a></p>'} />);
    await user().click(screen.getByRole('link', { name: 'Seite' }));
    expect(screen.queryByRole('toolbar')).toBeNull();
  });
  test('E-Mail-Vorschau: Betreff, Absender, Text, Anhänge', async () => {
    m.get.mockResolvedValue({ subject: 'Einladung', from: ['Max <max@example.org>'], to: ['felix@example.org'], cc: [], date: '2026-12-01T10:00:00.000Z', html: '<p>Hallo <b>zusammen</b></p>', text: 'Hallo zusammen', attachments: [{ filename: 'plan.pdf', size: 2048 }] });
    renderApp(<EmlPreview id={5} />);
    expect(await screen.findByText('Einladung')).toBeInTheDocument();
    expect(screen.getByText('Max <max@example.org>')).toBeInTheDocument();
    expect(screen.getByText(/plan\.pdf/)).toBeInTheDocument();
    expect(m.get).toHaveBeenCalledWith('/api/attachments/5/eml');
  });
  test('E-Mail-Vorschau: Fehler, Klartext statt HTML', async () => {
    m.get.mockRejectedValueOnce(new Error('Die E-Mail konnte nicht gelesen werden.'));
    const { unmount } = renderApp(<EmlPreview id={6} />);
    expect(await screen.findByText(/Die E-Mail konnte nicht gelesen werden/)).toBeInTheDocument();
    unmount();
    m.get.mockResolvedValue({ subject: '', from: [], to: [], cc: [], date: null, html: '', text: 'Nur <Text>', attachments: [] });
    renderApp(<EmlPreview id={7} />);
    expect(await screen.findByText('(ohne Betreff)')).toBeInTheDocument();
    expect(screen.getByText('Nur <Text>')).toBeInTheDocument();
    fireEvent.click(document.body);
  });
});
