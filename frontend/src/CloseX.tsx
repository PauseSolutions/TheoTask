import { Icon } from './icons.tsx';

// Schließen-Kreuz, das auf dem Handy immer oben rechts sichtbar bleibt, auch wenn die Karte scrollt.
// Am Computer blendet das Stylesheet es aus, dort gibt es das Kreuz in der Kopfzeile der Karte.
export default function CloseX({ onClick }: { onClick: () => void }) {
  return <button type="button" className="dlg-x" aria-label="Dialog schließen" onClick={onClick}><Icon n="x" size={24} /></button>;
}
