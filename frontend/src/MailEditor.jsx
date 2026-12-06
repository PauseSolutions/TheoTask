import { useEffect, useRef } from 'react';
import { clean, noteHtml } from './richtext.js';

// Kleiner Editor für Mail-Vorlagen: fett, kursiv, unterstrichen. Gespeichert wird als einfaches HTML.
export default function MailEditor({ value, onChange, label, minHeight = 96 }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.innerHTML = noteHtml(value); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const emit = () => onChange(clean(ref.current.innerHTML));
  const cmd = (c) => { ref.current?.focus(); try { document.execCommand('styleWithCSS', false, false); } catch { /* egal */ } document.execCommand(c); emit(); };
  const btn = (c, title, content, style) => (
    <button type="button" className="rt-b" aria-label={title} title={title} onMouseDown={(e) => e.preventDefault()} onClick={() => cmd(c)} style={style}>{content}</button>
  );
  return (
    <div className="rt-wrap" style={{ borderColor: '#CFCCC1', boxShadow: 'none' }}>
      <div className="rt-bar" role="toolbar" aria-label={`Formatierung: ${label}`}>
        {btn('bold', 'Fett', <b>F</b>)}
        {btn('italic', 'Kursiv', <i>K</i>)}
        {btn('underline', 'Unterstrichen', <u>U</u>)}
      </div>
      <div ref={ref} className="rt rt-ed mail-ed" style={{ minHeight, fontWeight: 400 }} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={label}
        onInput={emit} onBlur={emit}
        onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }} />
    </div>
  );
}
