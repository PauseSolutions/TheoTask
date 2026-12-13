// Notizen und Mail-Text: sicheres HTML, Klartext, Vorlage mit Platzhaltern
import { describe, test, expect } from 'vitest';
import { clean, noteHtml, notePlain } from '../src/richtext.ts';
import { buildMail, htmlToText, copyMail } from '../src/mail.ts';

describe('Sicheres HTML', () => {
  test('Skripte und Ereignisse werden entfernt', () => {
    expect(clean('<p>Hallo<script>alert(1)</script></p>')).toBe('<p>Hallo</p>');
    expect(clean('<img src=x onerror=alert(1)>')).not.toContain('onerror');
    expect(clean('<p onclick="x()">Text</p>')).toBe('<p>Text</p>');
  });
  test('Links öffnen in neuem Tab und ohne Verweis zurück', () => {
    const h = clean('<a href="https://example.org">Link</a>');
    expect(h).toContain('target="_blank"');
    expect(h).toContain('rel="noopener noreferrer"');
  });
  test('javascript-Links werden entfernt', () => expect(clean('<a href="javascript:alert(1)">x</a>')).not.toContain('javascript:'));
  test('Erlaubt bleiben Formatierung und Tabellen', () => {
    const h = '<p><b>fett</b> <i>kursiv</i></p><table><tbody><tr><td>A</td></tr></tbody></table>';
    expect(clean(h)).toBe(h);
  });
});

describe('Notiz anzeigen', () => {
  test('Alte Klartext-Notizen: Zeilenumbrüche werden <br>, Zeichen maskiert', () => {
    expect(noteHtml('Zeile 1\nZeile 2')).toBe('Zeile 1<br>Zeile 2');
    expect(noteHtml('a < b & c')).toBe('a &lt; b &amp; c');
  });
  test('Neue HTML-Notizen bleiben HTML, auch wenn sie mit unverpackter Zeile beginnen', () => {
    expect(noteHtml('<p>Hallo</p>')).toBe('<p>Hallo</p>');
    expect(noteHtml('Zeile 1<div>Zeile 2</div>')).toContain('<div>Zeile 2</div>');
  });
  test('Leer bleibt leer', () => { expect(noteHtml('')).toBe(''); expect(noteHtml(null)).toBe(''); });
  test('Klartext für Vorschau und Suche', () => {
    expect(notePlain('<p>Eins</p><p>Zwei</p>')).toBe('Eins\nZwei');
    expect(notePlain('Eins<br>Zwei')).toBe('Eins\nZwei');
    expect(notePlain('<p>mit <b>Marco</b></p>')).toBe('mit Marco');
    expect(notePlain('nur Text')).toBe('nur Text');
    expect(notePlain(undefined)).toBe('');
  });
  test('Tabellen werden zeilenweise zu Klartext', () => expect(notePlain('<table><tbody><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></tbody></table>')).toBe('A B\nC D'));
});

describe('E-Mail aus Vorlage', () => {
  const tpl = { head: 'Liebe Geschwister,', item: '• {titel}, Ansage am {ansage}\n{text}', foot: 'Herzliche Grüße' };
  const list = [
    { title: 'Kongress', announce_date: '2026-12-13', note: 'Mit Anreise.' },
    { title: 'Reinigung', announce_date: null, note: '' },
  ];
  const m = buildMail(tpl, list);
  test('Kopf, Einträge und Fuß stehen in dieser Reihenfolge', () => {
    const t = m.text;
    expect(t.indexOf('Liebe Geschwister')).toBeLessThan(t.indexOf('Kongress'));
    expect(t.indexOf('Kongress')).toBeLessThan(t.indexOf('Reinigung'));
    expect(t.indexOf('Reinigung')).toBeLessThan(t.indexOf('Herzliche Grüße'));
  });
  test('Platzhalter werden ersetzt, Datum steht lesbar da', () => {
    expect(m.text).toContain('• Kongress, Ansage am');
    expect(m.text).toMatch(/So\.?,? 13\. Dez/);
    expect(m.text).toContain('Mit Anreise.');
  });
  test('Titel mit Sonderzeichen werden maskiert, nicht als HTML gelesen', () => {
    const x = buildMail(tpl, [{ title: '<b>Fett</b> & mehr', announce_date: null, note: '' }]);
    expect(x.html).toContain('&lt;b&gt;Fett&lt;/b&gt; &amp; mehr');
  });
  test('Leere Zeilen (ohne Text) fallen weg, die Mail hat HTML und Klartext', () => {
    expect(m.html).toContain('<div>');
    expect(m.text).not.toMatch(/\n{3,}/);
  });
  test('htmlToText macht aus Blöcken Zeilen', () => expect(htmlToText('<div>Eins</div><div>Zwei</div>')).toBe('Eins\nZwei'));
});

describe('In die Zwischenablage', () => {
  test('Ohne ClipboardItem wird nur der Text kopiert', async () => {
    const written: string[] = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { written.push(t); } } });
    await copyMail({ html: '<b>x</b>', text: 'x' });
    expect(written).toEqual(['x']);
  });
});
