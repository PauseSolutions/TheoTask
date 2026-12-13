import DOMPurify from 'dompurify';

const TAGS = ['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'colgroup', 'col', 'blockquote', 'hr', 'span'];
const ATTRS = ['href', 'colspan', 'rowspan', 'target', 'rel'];

DOMPurify.addHook('afterSanitizeAttributes', (n: Element) => {
  if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener noreferrer'); }
});

export const clean = (html: string): string => DOMPurify.sanitize(html, { ALLOWED_TAGS: TAGS, ALLOWED_ATTR: ATTRS, ALLOW_DATA_ATTR: false });

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Auch Text, der mit einer unverpackten Zeile beginnt ("Zeile 1<div>Zeile 2</div>"), zählt als HTML
const looksHtml = (s: string) => /<\/?(p|div|table|tr|td|ul|ol|li|h[1-3]|br|b|strong|i|em|u|span|blockquote|a)(\s[^>]*)?\/?>/i.test(s);

// Alte Notizen sind Klartext, neue HTML. Beides wird sicher als HTML angezeigt.
export const noteHtml = (note: string | null | undefined): string => (!note ? '' : clean(looksHtml(note) ? note : esc(note).replace(/\n/g, '<br>')));

// Klartext für Vorschau und Suche
export const notePlain = (note: string | null | undefined): string => {
  if (!note) return '';
  if (!looksHtml(note)) return note;
  const d = document.createElement('div');
  d.innerHTML = clean(note).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|li|h[1-3])>/gi, '$&\n').replace(/<\/(td|th)>/gi, '$& ');
  return (d.textContent || '').replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
};
