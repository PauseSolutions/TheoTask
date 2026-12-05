import { useApp, Chip, SectionTitle, Empty } from '../ctx.jsx';
import { WARN } from '../util.js';

const RUBRICS = ['Listen', 'Anweisungen', 'Zugänge', 'Sicherheit', 'Finanzen'];

export default function Infos() {
  const { cards, openCard, openNew } = useApp();
  const infos = cards.filter((c) => c.kind === 'info');
  if (infos.length === 0) return <Empty>Noch keine Infos. <button className="link" onClick={() => openNew('info')}>Erste Info anlegen</button></Empty>;
  return (
    <>
      {RUBRICS.map((r) => {
        const list = infos.filter((c) => c.rubric === r);
        if (!list.length) return null;
        return (
          <section key={r} className="col" style={{ gap: 10 }}>
            <SectionTitle>{r}</SectionTitle>
            <div className="row" style={{ gap: 12, alignItems: 'stretch' }}>
              {list.map((c) => (
                <button key={c.id} className="card col" onClick={() => openCard(c.id)} style={{ flex: '1 1 230px', maxWidth: 340, padding: '16px 18px', textAlign: 'left', gap: 10 }}>
                  <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.35 }}>{c.title}</span>
                  <span className="row" style={{ gap: 8 }}><span className="muted small">{c.attachment_count} Dateien</span>{c.confidential && <Chip c={WARN}>Vertraulich</Chip>}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
