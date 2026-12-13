import { useApp } from '../../ctx.tsx';
import { Icon } from '../../icons.tsx';
import { PALETTE } from '../../util.ts';
import { Sun } from './parts.tsx';

// Erster Start: noch nichts angelegt, drei Schritte zeigen den Weg
export default function Onboarding({ hello, name }: { hello: string; name: string }) {
  const { setView, openNew } = useApp();
    const steps: [icon: string, title: string, text: string, cta: string, go: () => void][] = [
      ['people', 'Personen anlegen', 'Die Ältesten und DAG, damit du sie mit @ oder einem Tipp auf Karten wählen kannst.', 'Personen', () => setView('personen')],
      ['briefcase', 'Projekte anlegen', 'Optional: Bereiche wie Ältestenschaft oder Dienstkomitee, mit oder ohne Enddatum.', 'Projekte', () => setView('projekte')],
      ['tasks', 'Erste Aufgabe erfassen', 'Ein Satz genügt, zum Beispiel „Kontenprüfung @Uwe nächste Woche“.', 'Aufgabe erfassen', () => openNew('task')],
    ];
    return (
      <>
        <section className="hero">
          <Sun />
          <div style={{ position: 'relative', maxWidth: 560 }}>
            <h2 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15 }}>{hello}{name ? `, ${name}` : ''}. Willkommen.</h2>
            <p style={{ marginTop: 10, fontSize: 16, lineHeight: 1.55, opacity: 0.92 }}>Hier ist noch alles leer. In drei Schritten bist du startklar.</p>
          </div>
        </section>
        <div className="row" style={{ gap: 16, alignItems: 'stretch' }}>
          {steps.map(([ic, title, text, cta, go], i) => (
            <section key={title} className="card col" style={{ flex: '1 1 260px', padding: 22, gap: 12 }}>
              <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
                <span className="tile-ic" style={{ background: PALETTE[i]?.[0], color: PALETTE[i]?.[1] }}><Icon n={ic} size={22} /></span>
                <span className="muted small" style={{ fontWeight: 700, letterSpacing: '.06em' }}>SCHRITT {i + 1}</span>
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>{title}</h3>
              <p className="muted" style={{ fontSize: 15, lineHeight: 1.55 }}>{text}</p>
              <button className="ib go txt" style={{ minHeight: 44, alignSelf: 'flex-start', marginTop: 'auto' }} onClick={go}>{cta}<Icon n="arrowRight" size={18} /></button>
            </section>
          ))}
        </div>
      </>
    );
}

