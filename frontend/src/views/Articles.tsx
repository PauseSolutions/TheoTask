import { notePlain } from '../richtext.ts';
import { useState } from 'react';
import type { Card } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { useApp, Chip, Who, Empty, ListSearch } from '../ctx.tsx';
import { Icon } from '../icons.tsx';
import { cardMatches, TEAL, ago, prettyTitle, errMsg } from '../util.ts';

const isUrl = (s: string) => /^https?:\/\/\S+$/.test(s.trim());
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const srcTile = (h: string) => (h.startsWith('wol.') ? 'wol' : h.endsWith('jw.org') ? 'jw' : '');

function Source({ url }: { url: string }) {
  const h = host(url);
  return (
    <span className="row" style={{ gap: 10, flexWrap: 'nowrap', minWidth: 0 }}>
      <span className="srctile" style={{ background: '#EAF0DA', color: '#455A12' }}>{h ? srcTile(h) || <Icon n="link" size={18} /> : <Icon n="book" size={18} />}</span>
      <span className="muted small" style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h || 'Notiz'}</span>
    </span>
  );
}

function ArticleCard({ c }: { c: Card }) {
  const { openCard, projects, setView } = useApp();
  const pr = projects.find((x) => x.id === c.project_id);
  const title = prettyTitle(c.title);
  return (
    <article className="gcard kind-article" style={{ padding: '16px 16px 12px', gap: 12, overflow: 'visible' }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', gap: 10 }}>
        <Source url={c.url || c.title} />
        <span className="muted small" style={{ flex: 'none' }}>{ago(c.created_at)}</span>
      </div>
      <button className="t stretch clamp3" style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.3 }} onClick={() => openCard(c.id)}>{title}</button>
      {c.note && <p className="entry-note" style={{ WebkitLineClamp: 3 }}>{notePlain(c.note)}</p>}
      <div className="row" style={{ gap: 6 }}>
        {pr && <button type="button" className="chip plink" style={{ background: '#E1F0F1', color: '#0B5258', border: 0, cursor: 'pointer' }} title={`Zum Projekt ${pr.name}`} onClick={() => setView('projekt', pr.id)}><Icon n={pr.icon || 'briefcase'} size={13} />{pr.name}</button>}
        <Who ids={c.person_ids} />
      </div>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 'auto', flexWrap: 'nowrap' }}>
        <span className="muted small row" style={{ gap: 6 }}>{c.attachment_count > 0 && <><Icon n="paperclip" size={14} />{c.attachment_count}</>}</span>
        <div className="acts">
          {/^https?:\/\//.test(c.url) && <a className="ib ok" href={c.url} target="_blank" rel="noopener noreferrer" aria-label="Artikel öffnen" title="Artikel öffnen"><Icon n="external" size={18} /></a>}
        </div>
      </div>
    </article>
  );
}

export default function Articles() {
  const { cards, people, projects, reload, toast, discreet } = useApp();
  const [search, setSearch] = useState('');
  const [pid, setPid] = useState<number | null>(null);
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');

  const arts = cards.filter((c) => c.kind === 'article').sort((a, b) => b.id - a.id);
  const list = arts.filter((c) => (!pid || c.project_id === pid) && cardMatches(c, search, people, discreet));

  // Link eingefügt: sofort gemerkt, mit Rückgängig
  const remember = async (text: string) => {
    const t = text.trim();
    if (!t) return;
    try {
      const card = await api.post<Card>('/api/cards', { kind: 'article', title: t, url: isUrl(t) ? t : '', ...(pid ? { project_id: pid } : {}) });
      setUrl('');
      await reload();
      toast({ text: 'Artikel gemerkt', action: 'Rückgängig', onAction: async () => { await api.del(`/api/cards/${card.id}`); await reload(); } });
    } catch (e) { setErr(errMsg(e)); }
  };

  const h = isUrl(url) ? host(url) : '';

  return (
    <>
      <ListSearch value={search} onChange={setSearch} placeholder="Themen und Artikel durchsuchen" />
      <form className="addbar" onSubmit={(e) => { e.preventDefault(); remember(url); }}>
        <Icon n="link" size={22} style={{ color: '#0B5258' }} />
        <input aria-label="Link zu einem Artikel" placeholder="Link von wol.jw.org oder jw.org einfügen" value={url} onChange={(e) => setUrl(e.target.value)}
          onPaste={(e) => { const t = e.clipboardData.getData('text'); if (isUrl(t) && !url) { e.preventDefault(); remember(t); } }} />
        {h && <Chip c={TEAL}>{h}</Chip>}
        <button className="ib go txt" type="submit" style={{ minHeight: 48, padding: '0 20px' }} disabled={!url.trim()}><Icon n="check" size={20} />Merken</button>
      </form>
      {err && <div className="err" role="alert">{err}</div>}
      <p className="muted small" style={{ marginTop: -10 }}>Tipp: Link einfügen, fertig. Beim Einfügen wird er sofort gemerkt.</p>

      {arts.some((c) => c.project_id) && (
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className={`tab ${!pid ? 'tabon' : ''}`} onClick={() => setPid(null)}>Alle · {arts.length}</button>
          {projects.filter((p) => arts.some((c) => c.project_id === p.id)).map((p) => <button key={p.id} type="button" className={`tab ${pid === p.id ? 'tabon' : ''}`} onClick={() => setPid(pid === p.id ? null : p.id)}>{p.name} · {arts.filter((c) => c.project_id === p.id).length}</button>)}
        </div>
      )}

      {arts.length === 0 && (
        <section className="card col" style={{ padding: '44px 24px', alignItems: 'center', textAlign: 'center', gap: 12 }}>
          <span style={{ width: 84, height: 84, borderRadius: 24, background: '#E1F0F1', color: '#0B5258', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="book" size={42} /></span>
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>Deine Leseliste ist noch leer</h2>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.55, maxWidth: 440 }}>Füge oben einen Link von wol.jw.org oder jw.org ein. Öffne ihn danach und ordne ihn bei Bedarf einem Projekt zu.</p>
        </section>
      )}
      <div className="agrid">{list.map((c) => <ArticleCard key={c.id} c={c} />)}</div>
      {arts.length > 0 && list.length === 0 && <Empty>Zu diesem Projekt gibt es noch keine Artikel.</Empty>}
    </>
  );
}
