import DOMPurify from 'dompurify';
import { noteHtml } from './richtext.ts';
import { fmt } from './util.ts';
import type { Card, EmailTemplate } from '../../shared/types.ts';

// Fertige E-Mail: formatiert (HTML) und als reiner Text
export interface Mail { html: string; text: string }
// Was die E-Mail von einer Bekanntmachung braucht (auch die Beispiele in den Einstellungen)
export type MailItem = Pick<Card, 'title' | 'announce_date' | 'note'>

const esc = (s: unknown) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Für E-Mails nur schlichte Formatierung: fett, kursiv, unterstrichen, Absätze, Listen, Tabellen, Links
const MAIL_TAGS = ['b', 'strong', 'i', 'em', 'u', 's', 'br', 'p', 'div', 'span', 'ul', 'ol', 'li', 'a', 'table', 'tbody', 'thead', 'tr', 'td', 'th'];
const mailClean = (html: string) => DOMPurify.sanitize(html, { ALLOWED_TAGS: MAIL_TAGS, ALLOWED_ATTR: ['href', 'colspan', 'rowspan'], ALLOW_DATA_ATTR: false });
const BLOCKS = new Set(['DIV', 'P', 'LI', 'UL', 'OL', 'TABLE', 'TR']);

// Plaintext aus HTML: Blockende und <br> werden zu Zeilenumbrüchen
export function htmlToText(html: string): string {
  const d = document.createElement('div');
  d.innerHTML = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h[1-3])>/gi, '$&\n').replace(/<\/(td|th)>/gi, '$& ');
  return (d.textContent || '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Vorlage in Zeilen zerlegen: jede Zeile ist der HTML-Inhalt eines Blocks oder einer Folge von Text bis zum <br>
function htmlLines(html: string): string[] {
  const root = document.createElement('div');
  root.innerHTML = mailClean(html);
  const lines: string[] = []; let cur = '';
  const flush = () => { lines.push(cur); cur = ''; };
  for (const n of Array.from(root.childNodes)) {
    if (n instanceof HTMLElement) {
      if (n.tagName === 'BR') { flush(); continue; }
      if (BLOCKS.has(n.tagName)) { if (cur) flush(); lines.push(n.innerHTML === '<br>' ? '' : n.innerHTML); continue; }
      cur += n.outerHTML;
    } else cur += esc(n.textContent);
  }
  if (cur) flush();
  return lines;
}
const isEmptyHtml = (h: string) => htmlToText(h).trim() === '';
const asHtml = (s: string) => mailClean(noteHtml(s));

// Eine Bekanntmachung nach der Zeilen-Vorlage. Leere Zeilen (z. B. ohne Text) fallen weg.
function itemHtml(tpl: EmailTemplate, c: MailItem): string {
  const text = c.note ? asHtml(c.note) : '';
  return htmlLines(asHtml(tpl.item))
    .map((l) => l.split('{titel}').join(esc(c.title)).split('{ansage}').join(esc(fmt(c.announce_date))).split('{mailbis}').join('').split('{text}').join(text))
    .filter((l) => !isEmptyHtml(l))
    .map((l) => `<div>${l}</div>`).join('');
}

// E-Mail aus Vorlage und Bekanntmachungen: HTML (formatiert) und reiner Text
export function buildMail(tpl: EmailTemplate, list: MailItem[]): Mail {
  const block = (s: string) => htmlLines(asHtml(s)).map((l) => `<div>${l || '<br>'}</div>`).join('');
  const spacer = '<div><br></div>';
  const html = [block(tpl.head), list.map((c) => itemHtml(tpl, c)).join(''), block(tpl.foot)].filter(Boolean).join(spacer);
  return { html, text: htmlToText(html) };
}

// In die Zwischenablage: formatiert für Mail-Programme, dazu als reiner Text. Ohne ClipboardItem nur Text.
export async function copyMail({ html, text }: Mail): Promise<void> {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
  } else {
    await navigator.clipboard.writeText(text);
  }
}
