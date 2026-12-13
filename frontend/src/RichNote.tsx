import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Icon } from './icons.tsx';
import { clean, noteHtml } from './richtext.ts';

const TABLE = '<table><tbody>' + '<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(3) + '</tbody></table><p><br></p>';

// Anzeige als formatierter Text (z. B. Tabellen). Tippen darauf öffnet den Editor.
export default function RichNote({ value, onChange, onCommit, placeholder = 'Notiz hinzufügen …', startEditing = false }: {
  value: string; onChange: (v: string) => void; onCommit?: (v: string) => void; placeholder?: string; startEditing?: boolean;
}) {
  const [edit, setEdit] = useState(startEditing);
  const ed = useRef<HTMLDivElement>(null);
  const html = noteHtml(value);

  useEffect(() => { if (edit && ed.current) { try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* egal */ } ed.current.innerHTML = html; ed.current.focus(); } }, [edit]); // eslint-disable-line react-hooks/exhaustive-deps

  const cmd = (c: string, arg?: string) => { ed.current?.focus(); try { document.execCommand('styleWithCSS', false, 'false'); } catch { /* egal */ } document.execCommand(c, false, arg); };
  const read = () => {
    const el = ed.current;
    if (!el) return '';
    const h = clean(el.innerHTML);
    const empty = !(el.textContent ?? '').trim() && !/<table/i.test(h);
    return empty ? '' : h;
  };
  const finish = () => { const v = read(); setEdit(false); if (v !== (value || '')) { onChange(v); onCommit?.(v); } };
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); finish(); return; }
    if (e.key === 'Tab') { // in Tabellen von Zelle zu Zelle springen
      const sel = window.getSelection();
      const anchor = sel?.anchorNode;
      const cell = anchor ? (anchor instanceof Element ? anchor : anchor.parentElement)?.closest('td,th') : null;
      const table = cell?.closest('table');
      if (!sel || !cell || !table) return;
      e.preventDefault();
      const cells = [...table.querySelectorAll('td,th')];
      const next = cells[cells.indexOf(cell) + (e.shiftKey ? -1 : 1)];
      if (next) { const r = document.createRange(); r.selectNodeContents(next); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
      else if (!e.shiftKey && cell.parentElement) { const tr = cell.parentElement.cloneNode(true) as HTMLElement; tr.querySelectorAll('td,th').forEach((c) => { c.innerHTML = '<br>'; }); cell.parentElement.after(tr); const first = tr.firstElementChild; if (first) { const r = document.createRange(); r.selectNodeContents(first); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); } }
    }
  };
  const addLink = () => { const u = window.prompt('Adresse des Links'); if (u && /^(https?:|mailto:)/i.test(u.trim())) cmd('createLink', u.trim()); };
  const tb = (icon: string | null, label: string, fn: () => void, text?: ReactNode) => (
    <button type="button" className="rt-b" aria-label={label} title={label} onMouseDown={(e) => e.preventDefault()} onClick={fn}>{text || <Icon n={icon ?? 'list'} size={18} />}</button>
  );

  if (!edit) {
    return (
      <div className={`rt-view ${html ? '' : 'empty'}`} role="button" tabIndex={0} aria-label="Notiz bearbeiten"
        onClick={(e) => { if (!(e.target as HTMLElement).closest('a')) setEdit(true); }} onKeyDown={(e) => { if (e.key === 'Enter') setEdit(true); }}>
        {html ? <div className="rt" dangerouslySetInnerHTML={{ __html: html }} /> : <span>{placeholder}</span>}
        <span className="rt-edit"><Icon n="edit" size={14} />Bearbeiten</span>
      </div>
    );
  }
  return (
    <div className="rt-wrap">
      <div className="rt-bar" role="toolbar" aria-label="Formatierung">
        {tb(null, 'Fett', () => cmd('bold'), <b>F</b>)}
        {tb(null, 'Kursiv', () => cmd('italic'), <i>K</i>)}
        {tb(null, 'Überschrift', () => cmd('formatBlock', 'H3'), <b>H</b>)}
        {tb('list', 'Aufzählung', () => cmd('insertUnorderedList'))}
        {tb(null, 'Nummerierte Liste', () => cmd('insertOrderedList'), '1.')}
        {tb('calendar', 'Tabelle einfügen', () => cmd('insertHTML', TABLE))}
        {tb('link', 'Link', addLink)}
        <span style={{ flex: 1 }} />
        <button type="button" className="btn pri" style={{ minHeight: 36, padding: '0 14px' }} onClick={finish}>Fertig</button>
      </div>
      <div ref={ed} className="rt rt-ed" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Notiz" data-ph={placeholder}
        onKeyDown={onKey} onBlur={(e) => { if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) finish(); }} />
    </div>
  );
}
