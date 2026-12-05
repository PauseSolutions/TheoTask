import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Who, Tabs, Empty } from '../ctx.jsx';
import { TEAL, fileLabel } from '../util.js';

export default function Articles() {
  const { cards, tags, reload, openCard } = useApp();
  const [tag, setTag] = useState(null);
  const [manage, setManage] = useState(false);
  const [url, setUrl] = useState('');
  const [newTag, setNewTag] = useState('');
  const [err, setErr] = useState('');

  const arts = cards.filter((c) => c.kind === 'article');
  const list = arts.filter((c) => !tag || c.tag_ids.includes(tag));
  const run = async (fn) => { setErr(''); try { await fn(); await reload(); } catch (e) { setErr(e.message); } };

  const addArticle = () => {
    const u = url.trim();
    if (!u) return;
    run(async () => { await api.post('/api/cards', { kind: 'article', title: u, url: /^https?:\/\//.test(u) ? u : '' }); setUrl(''); });
  };

  return (
    <>
      <form className="card row" style={{ padding: '14px 16px', gap: 10, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); addArticle(); }}>
        <input className="inp" aria-label="Link zu einem Artikel" placeholder="Link von wol.jw.org oder jw.org einfügen" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="btn pri" type="submit" style={{ flex: 'none' }}>Merken</button>
      </form>
      <div className="row" style={{ gap: 8 }}>
        <Tabs items={[{ key: 'all', label: 'Alle', on: !tag, count: arts.length, onClick: () => setTag(null) },
          ...tags.map((t) => ({ key: t.id, label: t.name, on: tag === t.id, count: arts.filter((c) => c.tag_ids.includes(t.id)).length, onClick: () => setTag(t.id) }))]} />
        <button className="link" onClick={() => setManage(!manage)}>{manage ? 'Fertig' : 'Tags verwalten'}</button>
      </div>
      {manage && (
        <section className="card col" style={{ padding: '18px 20px', gap: 14, borderColor: '#0E6B73' }}>
          <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Tags verwalten</h2><p className="muted" style={{ fontSize: 14, marginTop: 2 }}>Tags anlegen oder löschen. Beim Löschen verschwindet der Tag von allen Artikeln, die Artikel selbst bleiben.</p></div>
          {tags.length === 0 && <Empty>Noch keine Tags.</Empty>}
          {tags.map((t) => (
            <div key={t.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid #EEECE6' }}>
              <div className="row" style={{ gap: 10 }}><Chip c={TEAL}>{t.name}</Chip><span className="muted small">{arts.filter((c) => c.tag_ids.includes(t.id)).length} Artikel</span></div>
              <button className="btn" onClick={() => run(async () => { await api.del(`/api/tags/${t.id}`); if (tag === t.id) setTag(null); })}>Löschen</button>
            </div>
          ))}
          <form className="row" style={{ gap: 10, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); const n = newTag.trim(); if (n) run(async () => { await api.post('/api/tags', { name: n }); setNewTag(''); }); }}>
            <input className="inp" aria-label="Neuer Tag" placeholder="Neuer Tag, z. B. Hirtenarbeit" value={newTag} onChange={(e) => setNewTag(e.target.value)} maxLength={40} />
            <button className="btn pri" type="submit" style={{ flex: 'none' }}>Tag anlegen</button>
          </form>
          {err && <div className="err" role="alert">{err}</div>}
        </section>
      )}
      {arts.length === 0 && <Empty>Noch keine Artikel. Füge oben einen Link ein.</Empty>}
      <div className="row" style={{ gap: 14, alignItems: 'stretch' }}>
        {list.map((c) => (
          <article key={c.id} className="card col" style={{ flex: '1 1 300px', maxWidth: 520, padding: '18px 20px', gap: 10 }}>
            <div className="row" style={{ gap: 8, justifyContent: 'space-between' }}>
              <span className="row" style={{ gap: 6 }}>{c.tag_ids.map((id) => { const t = tags.find((x) => x.id === id); return t && <Chip key={id} c={TEAL}>{t.name}</Chip>; })}</span>
              <span className="muted small">{/wol\.jw\.org/.test(c.url) ? 'wol.jw.org' : /jw\.org/.test(c.url) ? 'jw.org' : ''}</span>
            </div>
            <button className="t" style={{ fontSize: 17, fontWeight: 700 }} onClick={() => openCard(c.id)}>{c.title}</button>
            {c.note && <p style={{ fontSize: 14, lineHeight: 1.5, padding: '10px 12px', background: '#FAF9F6', borderRadius: 10, color: '#3D434B', whiteSpace: 'pre-wrap' }}>{c.note}</p>}
            <div className="row" style={{ gap: 6 }}><Who ids={c.person_ids} /></div>
            <div className="muted small" style={{ marginTop: 'auto' }}>{c.attachment_count ? fileLabel(c.attachment_count) : 'Keine Anhänge'}</div>
          </article>
        ))}
      </div>
    </>
  );
}
