// Bausteine der Oberfläche in einem simulierten Browser: anzeigen, bedienen, Rückmeldung an die App
import { describe, test, expect, beforeEach, afterEach, vi } from 'vitest';
import { screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Chip, Tabs, Who, Empty, SectionTitle, FilesChip, PersonPicker, ListSearch, BrandName } from '../src/ctx.tsx';
import { DateField, Popover, Calendar, SnoozeButton, PRESETS } from '../src/dates.tsx';
import { Icon, IconButton } from '../src/icons.tsx';
import { Tile } from '../src/views/today/parts.tsx';
import { Toast, OfflineBanner } from '../src/shell/Banners.tsx';
import { useState } from 'react';
import { renderApp } from './helpers.tsx';
import { WARN } from '../src/util.ts';

// Freitag, 11.12.2026
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-11T10:00:00')); });
afterEach(() => vi.useRealTimers());
const user = () => userEvent.setup({ delay: null });

describe('Kleine Bausteine', () => {
  test('Chip zeigt Inhalt in den gewählten Farben', () => {
    renderApp(<Chip c={WARN}>Überfällig</Chip>);
    const el = screen.getByText('Überfällig');
    expect(el).toHaveClass('chip');
    expect(el.style.color).toBe('rgb(138, 66, 0)');
  });
  test('Tabs: aktiver Knopf ist markiert, Antippen meldet zurück, Zähler steht dabei', async () => {
    const pick = vi.fn();
    renderApp(<Tabs items={[{ label: 'Alle', on: true, count: 4, onClick: vi.fn() }, { label: 'Offen', onClick: pick }]} />);
    expect(screen.getByRole('button', { name: 'Alle · 4' })).toHaveClass('tabon');
    await user().click(screen.getByRole('button', { name: 'Offen' }));
    expect(pick).toHaveBeenCalledTimes(1);
  });
  test('Who zeigt Namen, unbekannte Nummern nicht', () => {
    renderApp(<Who ids={[1, 99, 2]} />);
    expect(screen.getByText('Felix')).toBeInTheDocument();
    expect(screen.getByText('Max')).toBeInTheDocument();
    expect(screen.queryByText('99')).toBeNull();
  });
  test('FilesChip nur ab einem Anhang, Empty und SectionTitle zeigen Text', () => {
    const { rerender } = renderApp(<><FilesChip n={0} /><Empty>Nichts da</Empty><SectionTitle>Überschrift</SectionTitle></>);
    expect(screen.queryByText(/Anhang/)).toBeNull();
    expect(screen.getByText('Nichts da')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Überschrift' })).toBeInTheDocument();
    rerender(<FilesChip n={2} />);
  });
  test('BrandName hebt das letzte Wort hervor', () => {
    renderApp(<BrandName name="Musterstadt-Nord" />);
    expect(screen.getByText('Nord')).toHaveStyle({ color: '#0E6B73' });
  });
  test('IconButton: Beschriftung für Screenreader, Klick, gesperrt, als Link', async () => {
    const click = vi.fn();
    renderApp(<><IconButton icon="check" label="Erledigt" onClick={click} /><IconButton icon="x" label="Gesperrt" disabled onClick={click} /><IconButton icon="download" label="Laden" href="/api/x" /></>);
    await user().click(screen.getByRole('button', { name: 'Erledigt' }));
    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Gesperrt' })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Laden' })).toHaveAttribute('href', '/api/x');
  });
  test('Icon kennt unbekannte Namen, ohne zu brechen', () => {
    const { container } = renderApp(<Icon n="gibtsnicht" />);
    expect(container.querySelector('svg')).toBeTruthy();
  });
  test('Tile zeigt Zahl, Beschriftung und meldet das Antippen', async () => {
    const click = vi.fn();
    renderApp(<Tile icon="tasks" tone={WARN} count={3} label="Für mich" sub="was du selbst erledigst" on hot onClick={click} />);
    const t = screen.getByRole('button', { pressed: true });
    expect(within(t).getByText('3')).toBeInTheDocument();
    await user().click(t);
    expect(click).toHaveBeenCalled();
  });
  test('Toast: Text, Aktion ruft zurück und schließt', async () => {
    const action = vi.fn(); const close = vi.fn();
    renderApp(<Toast item={{ text: 'Erledigt', action: 'Rückgängig', onAction: action }} onClose={close} />);
    expect(screen.getByRole('status')).toHaveTextContent('Erledigt');
    await user().click(screen.getByRole('button', { name: 'Rückgängig' }));
    expect(close).toHaveBeenCalled(); expect(action).toHaveBeenCalled();
  });
  test('Offline-Hinweis mit „Erneut versuchen“', async () => {
    const retry = vi.fn();
    renderApp(<OfflineBanner onRetry={retry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Keine Verbindung');
    await user().click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(retry).toHaveBeenCalled();
  });
  test('ListSearch: tippen meldet, Leeren-Knopf erscheint nur mit Text', async () => {
    const Box = () => { const [v, setV] = useState(''); return <ListSearch value={v} onChange={setV} placeholder="Suchen" />; };
    renderApp(<Box />);
    expect(screen.queryByRole('button', { name: 'Suche leeren' })).toBeNull();
    await user().type(screen.getByRole('searchbox', { name: 'Suchen' }), 'abc');
    expect(screen.getByRole('searchbox')).toHaveValue('abc');
    await user().click(screen.getByRole('button', { name: 'Suche leeren' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
  });
});

describe('Aufklappfenster', () => {
  const Demo = () => (
    <Popover trigger={({ toggle, open }) => <button onClick={toggle}>{open ? 'zu' : 'auf'}</button>}>
      {({ close }) => <div><p>Inhalt</p><button onClick={close}>Fertig</button></div>}
    </Popover>
  );
  test('öffnet und schließt per Knopf', async () => {
    renderApp(<Demo />);
    expect(screen.queryByText('Inhalt')).toBeNull();
    await user().click(screen.getByRole('button', { name: 'auf' }));
    expect(screen.getByText('Inhalt')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: 'Fertig' }));
    expect(screen.queryByText('Inhalt')).toBeNull();
  });
  test('Esc und Klick daneben schließen', async () => {
    renderApp(<><Demo /><p>draußen</p></>);
    await user().click(screen.getByRole('button', { name: 'auf' }));
    await user().keyboard('{Escape}');
    expect(screen.queryByText('Inhalt')).toBeNull();
    await user().click(screen.getByRole('button', { name: 'auf' }));
    fireEvent.mouseDown(screen.getByText('draußen'));
    expect(screen.queryByText('Inhalt')).toBeNull();
  });
});

describe('Datum wählen', () => {
  test('Kalender: Tag antippen meldet das Datum, Monat blättern, Heute', async () => {
    const pick = vi.fn();
    renderApp(<Calendar value="2026-12-11" onPick={pick} />);
    expect(screen.getByText('Dezember 2026')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: /24\. Dez/ }));
    expect(pick).toHaveBeenLastCalledWith('2026-12-24');
    await user().click(screen.getByRole('button', { name: 'Nächster Monat' }));
    expect(screen.getByText('Januar 2027')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: 'Vorheriger Monat' }));
    await user().click(screen.getByRole('button', { name: 'Vorheriger Monat' }));
    expect(screen.getByText('November 2026')).toBeInTheDocument();
    await user().click(screen.getByRole('button', { name: 'Heute' }));
    expect(pick).toHaveBeenLastCalledWith('2026-12-11');
  });
  test('Kalender hat in jedem Monat dieselbe Höhe: immer 42 Tagesfelder, damit beim Blättern nichts wandert', async () => {
    renderApp(<Calendar value="2026-02-10" onPick={vi.fn()} />); // Februar 2026 füllt nur vier Wochen
    const count = () => document.querySelectorAll('.cal-grid .cal-day').length;
    expect(count()).toBe(42);
    for (let i = 0; i < 6; i++) { await user().click(screen.getByRole('button', { name: 'Nächster Monat' })); expect(count()).toBe(42); }
    expect(document.querySelectorAll('.cal-grid button.cal-day').length).toBeGreaterThanOrEqual(28); // nur echte Tage sind Knöpfe, die Füllfelder nicht
  });
  test('Kalender: die Woche beginnt am Montag, der Tag des Werts ist markiert', () => {
    renderApp(<Calendar value="2026-12-11" onPick={vi.fn()} />);
    const days = screen.getAllByText(/^(Mo|Di|Mi|Do|Fr|Sa|So)$/).map((e) => e.textContent);
    expect(days).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(screen.getByRole('button', { name: /11\. Dez/ })).toHaveAttribute('aria-pressed', 'true');
  });
  test('DateField: Schnellwahl, einen Tag früher/später, Datum entfernen', async () => {
    const change = vi.fn();
    const Box = () => { const [v, setV] = useState<string | null>('2026-12-15'); return <DateField value={v} onChange={(d) => { change(d); setV(d); }} presets={PRESETS.follow} />; };
    renderApp(<Box />);
    await user().click(screen.getByRole('button', { name: 'Einen Tag später' }));
    expect(change).toHaveBeenLastCalledWith('2026-12-16');
    await user().click(screen.getByRole('button', { name: 'Einen Tag früher' }));
    expect(change).toHaveBeenLastCalledWith('2026-12-15');
    await user().click(screen.getByRole('button', { name: /Morgen/ }));
    expect(change).toHaveBeenLastCalledWith('2026-12-12');
    await user().click(screen.getByRole('button', { name: 'Datum entfernen' }));
    expect(change).toHaveBeenLastCalledWith(null);
    expect(screen.getByText('Datum wählen')).toBeInTheDocument();
  });
  test('SnoozeButton: Auswahl meldet das Datum und schließt', async () => {
    const pick = vi.fn();
    renderApp(<SnoozeButton value={null} onPick={pick} label="Wiedervorlage setzen" />);
    await user().click(screen.getByRole('button', { name: 'Wiedervorlage setzen' }));
    await user().click(screen.getByRole('button', { name: /Nächste Woche/ }));
    expect(pick).toHaveBeenCalledWith('2026-12-14');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  test('SnoozeButton: Datum wählen öffnet den Kalender, Entfernen nur bei gesetztem Datum', async () => {
    const pick = vi.fn();
    renderApp(<SnoozeButton value="2026-12-20" onPick={pick} label="Ende" removeLabel="Ende entfernen" />);
    await user().click(screen.getByRole('button', { name: 'Ende' }));
    await user().click(screen.getByRole('button', { name: /Datum wählen/ }));
    await user().click(screen.getByRole('button', { name: /24\. Dez/ }));
    expect(pick).toHaveBeenLastCalledWith('2026-12-24');
    await user().click(screen.getByRole('button', { name: 'Ende' }));
    await user().click(screen.getByRole('button', { name: 'Ende entfernen' }));
    expect(pick).toHaveBeenLastCalledWith(null);
  });
});

describe('Personen wählen', () => {
  test('Feld zeigt „Person wählen“, Liste ist nach Ä, DAG, VK geordnet, Auswahl wird gemeldet', async () => {
    const change = vi.fn();
    const Box = () => { const [v, setV] = useState<number[]>([]); return <PersonPicker value={v} onChange={(ids) => { change(ids); setV(ids); }} />; };
    renderApp(<Box />);
    await user().click(screen.getByRole('button', { name: /Person wählen/ }));
    const names = screen.getAllByRole('option').map((o) => o.textContent?.replace(/^./, '').trim());
    expect(names).toEqual(['Felix', 'Max', 'Uwe']);
    await user().click(screen.getByRole('option', { name: /Max/ }));
    expect(change).toHaveBeenLastCalledWith([2]);
    await user().click(screen.getByRole('option', { name: /Felix/ }));
    expect(change).toHaveBeenLastCalledWith([2, 1]);
    await user().click(screen.getByRole('option', { name: /Max/ }));
    expect(change).toHaveBeenLastCalledWith([1]);
  });
  test('Suche in der Liste, „Niemanden“ leert', async () => {
    const change = vi.fn();
    renderApp(<PersonPicker value={[1, 3]} onChange={change} />);
    await user().click(screen.getByRole('button', { name: /Felix/ }));
    await user().type(screen.getByRole('textbox', { name: 'Person suchen' }), 'uw');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    await user().click(screen.getByRole('button', { name: 'Niemanden' }));
    expect(change).toHaveBeenLastCalledWith([]);
  });
  test('Ohne Personen steht ein Hinweis da', () => {
    renderApp(<PersonPicker value={[]} onChange={vi.fn()} />, { people: [] });
    expect(screen.getByText(/Noch keine Personen angelegt/)).toBeInTheDocument();
  });
  test('Archivierte Personen sind nicht wählbar, außer sie sind schon gewählt', async () => {
    renderApp(<PersonPicker value={[2]} onChange={vi.fn()} inline />, { people: [{ id: 1, name: 'Felix', role: 'Ältester', archived: false }, { id: 2, name: 'Alt', role: 'DAG', archived: true }, { id: 3, name: 'Weg', role: 'DAG', archived: true }] });
    const opts = screen.getAllByRole('option').map((o) => o.textContent);
    expect(opts.some((t) => t?.includes('Alt'))).toBe(true);
    expect(opts.some((t) => t?.includes('Weg'))).toBe(false);
  });
});
