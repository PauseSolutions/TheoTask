// Einheitlicher Symbolsatz (Linien, 24er Raster, currentColor). Reine SVG, keine Abhängigkeit.
import type { CSSProperties, MouseEventHandler, ReactNode } from 'react';

const S: Record<string, ReactNode> = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  flag: <path d="M5.5 21V4M5.5 4.5h11l-2.2 3.8 2.2 3.7h-11" />,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  calendar: <><rect x="4" y="5.5" width="16" height="14.5" rx="3" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  chevL: <path d="M14.5 6l-6 6 6 6" />,
  chevR: <path d="M9.5 6l6 6-6 6" />,
  chevD: <path d="M6 9.5l6 6 6-6" />,
  chevU: <path d="M6 14.5l6-6 6 6" />,
  trash: <path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7M10.5 11v5M13.5 11v5" />,
  undo: <path d="M9 7L4.5 11.5 9 16M5 11.5h8.5a5.5 5.5 0 010 11H12" />,
  home: <path d="M4 11l8-6.5 8 6.5v8.5H4zM10 19.5v-5h4v5" />,
  tasks: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 12.2l2.4 2.4 4.6-5" /></>,
  megaphone: <path d="M4 10v4h3l7 4.5v-13L7 10zM18 9.5a4 4 0 010 5" />,
  meeting: <><circle cx="9" cy="9" r="3" /><path d="M3.5 19c.5-3 2.7-4.5 5.5-4.5s5 1.5 5.5 4.5" /><circle cx="17" cy="10" r="2.4" /><path d="M16.5 14.6c2.3 0 3.7 1.2 4 3.4" /></>,
  book: <path d="M5 5.5a2 2 0 012-2h11v15H7a2 2 0 00-2 2zM5 18.5a2 2 0 012-2h11" />,
  folder: <path d="M3.5 7.5a2 2 0 012-2h4l2 2.5h7a2 2 0 012 2v7.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z" />,
  archive: <path d="M4 7.5h16V10H4zM5.5 10v8a1.5 1.5 0 001.5 1.5h10a1.5 1.5 0 001.5-1.5v-8M10 13.5h4" />,
  people: <><circle cx="9.5" cy="8.5" r="3.2" /><path d="M3.5 19.5c.4-3.2 2.8-5 6-5s5.6 1.8 6 5" /><path d="M16 5.6a3 3 0 010 5.8M18 14.8c1.6.5 2.6 1.9 2.8 4" /></>,
  briefcase: <><rect x="3.5" y="7.5" width="17" height="12" rx="2.5" /><path d="M9 7.5V6a1.5 1.5 0 011.5-1.5h3A1.5 1.5 0 0115 6v1.5M3.5 13h17" /></>,
  mail: <><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="M4 7.5l8 6 8-6" /></>,
  shield: <path d="M12 3.5l7 2.8v5.4c0 4.2-2.7 7.3-7 8.8-4.3-1.5-7-4.6-7-8.8V6.3z" />,
  user: <><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.5-3.8 3.3-5.8 7-5.8s6.5 2 7 5.8" /></>,
  download: <path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 19.5h14" />,
  upload: <path d="M12 15.5V4.5M7.5 9L12 4.5 16.5 9M5 19.5h14" />,
  paperclip: <path d="M17.5 11.5l-6.2 6.2a3.5 3.5 0 01-5-5l7-7a2.3 2.3 0 013.3 3.3l-7 7a1.1 1.1 0 01-1.6-1.6l6-6" />,
  link: <path d="M10 14a3.5 3.5 0 005 0l3-3a3.5 3.5 0 00-5-5l-1 1M14 10a3.5 3.5 0 00-5 0l-3 3a3.5 3.5 0 005 5l1-1" />,
  arrowRight: <path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5" />,
  tag: <><path d="M3.5 12.2V5.5a2 2 0 012-2h6.7l8.3 8.3a2 2 0 010 2.8l-5.9 5.9a2 2 0 01-2.8 0z" /><circle cx="8.5" cy="8.5" r="1.3" /></>,
  eye: <><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3.5 3.5l17 17" /><path d="M9.9 5.8A9.7 9.7 0 0112 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 01-3.2 3.9M6.3 7.3A16 16 0 002.5 12S6 18.5 12 18.5c1.5 0 2.8-.4 4-.9" /><path d="M10 10a3 3 0 004 4" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="9.5" rx="2.5" /><path d="M8 10.5V8a4 4 0 018 0v2.5" /></>,
  repeat: <path d="M5 11V9.5A3.5 3.5 0 018.5 6H18M15 3l3 3-3 3M19 13v1.5a3.5 3.5 0 01-3.5 3.5H6M9 21l-3-3 3-3" />,
  edit: <path d="M5 19l1-4L16.5 4.5a2 2 0 012.8 2.8L9 17.5zM14.5 6.5l3 3" />,
  key: <><circle cx="8" cy="15" r="3.8" /><path d="M10.8 12.2L19.5 3.5M15.5 7.5l2.5 2.5M17.8 5.2l2 2" /></>,
  wallet: <><path d="M4 7.5A2.5 2.5 0 016.5 5H18v3" /><rect x="3.5" y="7.5" width="17" height="12" rx="2.5" /><path d="M20.5 12.5h-4a1.8 1.8 0 000 3.6h4" /></>,
  list: <path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" />,
  external: <path d="M13.5 4.5H19.5v6M19 5l-8 8M18 14v3.5a2 2 0 01-2 2H6.5a2 2 0 01-2-2V8a2 2 0 012-2H10" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6" /></>,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.7" /><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4" /></>,
  file: <path d="M6.5 3.5h7l4.5 4.5v11a1.5 1.5 0 01-1.5 1.5h-10A1.5 1.5 0 015 19V5a1.5 1.5 0 011.5-1.5zM13.5 3.5V8H18" />,
  logout: <path d="M15 4.5h3a2 2 0 012 2v11a2 2 0 01-2 2h-3M10 8l-4 4 4 4M6 12h10" />,
  inbox: <path d="M4 13l2.2-6.5A2 2 0 018.1 5h7.8a2 2 0 011.9 1.5L20 13v4.5a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 13h4.5l1 2.5h5l1-2.5H20" />,
  chat: <path d="M5 5.5h14a1.5 1.5 0 011.5 1.5v8a1.5 1.5 0 01-1.5 1.5h-7l-4.5 3.5V16.5H5A1.5 1.5 0 013.5 15V7A1.5 1.5 0 015 5.5z" />,
  mic:<><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v2.5" /></>,
};

export function Icon({ n, size = 20, style }: { n: string; size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none', display: 'block', ...style }}>
      {S[n]}
    </svg>
  );
}

// Symbolknopf mit Beschriftung für Screenreader und Maus-Hinweis. `text` zeigt zusätzlich ein Wort daneben.
export interface IconButtonProps {
  icon: string; label: string; onClick?: MouseEventHandler<HTMLButtonElement>; tone?: 'danger' | 'flat' | 'ok' | 'go' | string;
  text?: string; pressed?: boolean; disabled?: boolean; style?: CSSProperties; href?: string; size?: number;
}
export function IconButton({ icon, label, onClick, tone, text, pressed, disabled, style, href, size = 20 }: IconButtonProps) {
  const cls = `ib ${tone || ''} ${text ? 'txt' : ''} ${pressed ? 'on' : ''}`;
  const inner = (<><Icon n={icon} size={size} />{text && <span>{text}</span>}</>);
  if (href) return <a className={cls} href={href} aria-label={label} title={label} style={style}>{inner}</a>;
  return (
    <button type="button" className={cls} aria-label={label} title={label} aria-pressed={pressed === undefined ? undefined : pressed} disabled={disabled} onClick={onClick} style={style}>
      {inner}
    </button>
  );
}
