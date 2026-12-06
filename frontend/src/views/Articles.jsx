import { notePlain } from '../richtext.js';
import { useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip, Who, Empty, ListSearch } from '../ctx.jsx';
import { Icon, IconButton } from '../icons.jsx';
import { Popover } from '../dates.jsx';
import { RubricFilter, inRubric } from '../RubricUI.jsx';
import { cardMatches, TEAL, GREY, ago, prettyTitle } from '../util.js';

const isUrl = (s) => /^https?:\/\/\S+$/.test(s.trim());
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const srcTile = (h) => (h.startsWith('wol.') ? 'wol' : h.endsWith('jw.org') ? 'jw' : '');

function Source({ url }) {
  const h = host(url);
  return (
    <span className="row" style={{ gap: 10, flexWrap: 'nowrap', minWidth: 0 }}>
      <span className="srctile" style={{ background: '#EAF0DA', color: '#455A12' }}>{h ? srcTile(h) || <Icon n="link" size={18} /> : <Icon n="book" size={18} />}</span>
      <span className="muted small" style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h || 'Notiz'}</span>
    </span>
  );
}

function TagMenu({ card, tags, onToggle }) {
  return (
    <Popover align="right" trigger={({ toggle, open }) => <IconButton icon="tag" label="Tags wählen" pressed={open} onClick={toggle} />}>
      {() => (
        <div className="col" style={{ gap: 2 }}>
          <div className="lbl" style={{ margin: '4px 8px 6px' }}>Tags</div>
          {tags.length === 0 && <p className="muted small" style={{ padding: '6px 10px' }}>Noch keine Tags. Lege sie über das Zahnrad an.</p>}
          {tags.map((t) => {
            const on = card.tag_ids.includes(t.id);
            return (
              <button key={t.id} type="button" className="prow" role="menuitemcheckbox" aria-checked={on} onClick={() => onToggle(t.id, on)}>
                <span>{t.name}</span>
                <span style={{ width: 22, height: 22, borderRadius: 7, border: on ? '0' : '1.5px solid #CFCCC1', background: on ? '#0E6B73' : '#fff', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{on && <Icon n="check" size={14} />}</span>
              </button>
            );
          })}
        </div>
      )}
    </Popover>
  );
}

function ArticleCard({ c, tags, onToggleTag }) {
  const { openCard } = useApp();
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
        {c.tag_ids.map((id) => { const t = tags.find((x) => x.id === id); return t && <Chip key={id} c={TEAL}>{t.name}</Chip>; })}
        <Who ids={c.person_ids} />
      </div>
      <div className="row" style={{ justifyContent: 'space-between', marginTop: 'auto', flexWrap: 'nowrap' }}>
        <span className="muted small row" style={{ gap: 6 }}>{c.attachment_count > 0 && <><Icon n="paperclip" size={14} />{c.attachment_count}</>}</span>
        <div className="acts">
          <TagMenu card={c} tags={tags} onToggle={(tid, on) => onToggleTag(c, tid, on)} />
          {/^https?:\/\//.test(c.url) && <a className="ib ok" href={c.url} target="_blank" rel="noopener noreferrer" aria-label="Artikel öffnen" title="Artikel öffnen"><Icon n="external" size={18} /></a>}
        </div>
      </div>
    </article>
  );
}

export default function Articles() {
  const { cards, people, tags, reload, toast, discreet } = useApp();
  const [search, setSearch] = useState('');
  const [rub, setRub] = useState('all');
  const [tag, setTag] = useState(null);
  const [manage, setManage] = useState(false);
  const [url, setUrl] = useState('');
  const [newTag, setNewTag] = useState('');
  const [err, setErr] = useState('');

  const arts = cards.filter((c) => c.kind === 'article').sort((a, b) => b.id - a.id);
  const list = arts.filter((c) => (!tag || c.tag_ids.includes(tag)) && inRubric(c, rub) && cardMatches(c, search, people, discreet));
  const run = async (fn) => { setErr(''); try { await fn(); await reload(); } catch (e) { setErr(e.message); } };

  // Link eingefügt: sofort gemerkt, mit Rückgängig
  const remember = async (text) => {
    const t = text.trim();
    if (!t) return;
    try {
      const card = await api.post('/api/cards', { kind: 'article', title: t, url: isUrl(t) ? t : '', tag_ids: tag ? [tag] : [] });
      setUrl('');
      await reload();
      toast({ text: 'Artikel gemerkt', action: 'Rückgängig', onAction: async () => { await api.del(`/api/cards/${card.id}`); await reload(); } });
    } catch (e) { setErr(e.message); }
  };

  const toggleTag = (c, tid, on) => run(() => api.patch(`/api/cards/${c.id}`, { tag_ids: on ? c.tag_ids.filter((i) => i !== tid) : [...c.tag_ids, tid] }));
  const h = isUrl(url) ? host(url) : '';

  return (
    <>
      <ListSearch value={search} onChange={setSearch} placeholder="Themen und Artikel durchsuchen" />
      <RubricFilter value={rub} onChange={setRub} items={arts} />
      <form className="addbar" onSubmit={(e) => { e.preventDefault(); remember(url); }}>
        <Icon n="link" size={22} style={{ color: '#0B5258' }} />
        <input aria-label="Link zu einem Artikel" placeholder="Link von wol.jw.org oder jw.org einfügen" value={url} onChange={(e) => setUrl(e.target.value)}
          onPaste={(e) => { const t = e.clipboardData.getData('text'); if (isUrl(t) && !url) { e.preventDefault(); remember(t); } }} />
        {h && <Chip c={TEAL}>{h}</Chip>}
        <button className="ib go txt" type="submit" style={{ minHeight: 48, padding: '0 20px' }} disabled={!url.trim()}><Icon n="check" size={20} />Merken</button>
      </form>
      <p className="muted small" style={{ marginTop: -10 }}>Tipp: Link einfügen, fertig. Beim Einfügen wird er sofort gemerkt.</p>

      <div className="row" style={{ gap: 8 }}>
        <button type="button" className={`tab ${!tag ? 'tabon' : ''}`} onClick={() => setTag(null)}>Alle · {arts.length}</button>
        {tags.map((t) => <button key={t.id} type="button" className={`tab ${tag === t.id ? 'tabon' : ''}`} onClick={() => setTag(tag === t.id ? null : t.id)}>{t.name} · {arts.filter((c) => c.tag_ids.includes(t.id)).length}</button>)}
        <IconButton icon="gear" label={manage ? 'Tag-Verwaltung schließen' : 'Tags verwalten'} pressed={manage} onClick={() => setManage(!manage)} />
      </div>

      {manage && (
        <section className="card col" style={{ padding: '18px 20px', gap: 14, borderColor: '#0E6B73' }}>
          <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Tags verwalten</h2><p className="muted" style={{ fontSize: 14, marginTop: 2 }}>Tags anlegen oder löschen. Beim Löschen verschwindet der Tag von allen Artikeln, die Artikel selbst bleiben.</p></div>
          {tags.length === 0 && <Empty>Noch keine Tags.</Empty>}
          {tags.map((t) => (
            <div key={t.id} className="row" style={{ justifyContent: 'space-between', padding: '4px 0', borderTop: '1px solid #EEECE6' }}>
              <div className="row" style={{ gap: 10 }}><Chip c={TEAL}>{t.name}</Chip><span className="muted small">{arts.filter((c) => c.tag_ids.includes(t.id)).length} Artikel</span></div>
              <IconButton icon="trash" label={`Tag ${t.name} löschen`} tone="danger" onClick={() => run(async () => { await api.del(`/api/tags/${t.id}`); if (tag === t.id) setTag(null); })} />
            </div>
          ))}
          <form className="row" style={{ gap: 10, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); const n = newTag.trim(); if (n) run(async () => { await api.post('/api/tags', { name: n }); setNewTag(''); }); }}>
            <input className="inp" aria-label="Neuer Tag" placeholder="Neuer Tag, z. B. Hirtenarbeit" value={newTag} onChange={(e) => setNewTag(e.target.value)} maxLength={40} />
            <button className="ib go txt" type="submit" style={{ flex: 'none', minHeight: 48 }}><Icon n="plus" size={18} />Tag anlegen</button>
          </form>
          {err && <div className="err" role="alert">{err}</div>}
        </section>
      )}

      {arts.length === 0 && (
        <section className="card col" style={{ padding: '44px 24px', alignItems: 'center', textAlign: 'center', gap: 12 }}>
          <span style={{ width: 84, height: 84, borderRadius: 24, background: '#E1F0F1', color: '#0B5258', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="book" size={42} /></span>
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>Deine Leseliste ist noch leer</h2>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.55, maxWidth: 440 }}>Füge oben einen Link von wol.jw.org oder jw.org ein. Mit dem Tag-Symbol an der Karte sortierst du ihn in ein Thema.</p>
        </section>
      )}
      <div className="agrid">{list.map((c) => <ArticleCard key={c.id} c={c} tags={tags} onToggleTag={toggleTag} />)}</div>
      {arts.length > 0 && list.length === 0 && <Empty>Zu diesem Tag gibt es noch keine Artikel.</Empty>}
    </>
  );
}
