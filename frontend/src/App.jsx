import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler } from './api.js';
import { Ctx, Logo } from './ctx.jsx';
import Login from './Login.jsx';
import CardModal from './CardModal.jsx';
import NewModal from './NewModal.jsx';
import Today from './views/Today.jsx';
import Tasks from './views/Tasks.jsx';
import Announcements from './views/Announcements.jsx';
import Agenda from './views/Agenda.jsx';
import Articles from './views/Articles.jsx';
import Infos from './views/Infos.jsx';
import Archive from './views/Archive.jsx';
import People from './views/People.jsx';
import Projects from './views/Projects.jsx';
import Template from './views/Template.jsx';
import Account from './views/Account.jsx';
import Backup from './views/Backup.jsx';
import { today, diff, annKey } from './util.js';

const HEADS = {
  heute: ['Heute', 'Das steht für dich an.'],
  aufgaben: ['Aufgaben', 'Wer macht was, wo hakst du nach, was kommt wann wieder auf den Tisch.'],
  ann: ['Bekanntmachungen', 'Was angesagt werden muss, und wann die E-Mail raus soll.'],
  agenda: ['Ältestenbesprechung', 'Punkte für die Agenda sammeln, abhaken, Aufgaben daraus machen.'],
  themen: ['Themen und Artikel', 'Artikel von wol.jw.org und jw.org, nach Thema sortiert.'],
  infos: ['Infos und Dokumente', 'Listen, Anweisungen und Zugänge, die du oft brauchst.'],
  archiv: ['Archiv', 'Alles Erledigte an einem Ort. Ein Klick holt eine Karte zurück.'],
  personen: ['Personen', 'Älteste, DAG und andere anlegen. Archivierte Personen verschwinden aus der Auswahl, bleiben aber auf alten Karten stehen.'],
  projekte: ['Projekte', 'Aufgaben gehören zu einem Projekt, zum Beispiel Ältestenschaft, Dienstkomitee oder ein einmaliges Vorhaben.'],
  vorlage: ['E-Mail-Vorlage', 'So wird der Text für die Rundmail aus den gewählten Bekanntmachungen gebaut.'],
  sicherung: ['Sicherung', 'Alle Daten und Anhänge sichern oder wiederherstellen, damit nichts verloren geht.'],
  konto: ['Konto', 'Passwort ändern und abmelden.'],
};

export default function App() {
  const [auth, setAuth] = useState({ loading: true, hasUsers: true, user: null });
  const [data, setData] = useState({ people: [], projects: [], tags: [], template: null, cards: [] });
  const [view, setView] = useState('heute');
  const [openId, setOpenId] = useState(null);
  const [newType, setNewType] = useState(null);
  const [filters, setFilters] = useState({ person: null, project: null });
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const checkAuth = useCallback(async () => {
    try {
      const s = await api.get('/api/auth/status');
      setAuth({ loading: false, hasUsers: s.hasUsers, user: s.user });
    } catch {
      setAuth({ loading: false, hasUsers: true, user: null });
    }
  }, []);
  useEffect(() => { checkAuth(); }, [checkAuth]);
  useEffect(() => setUnauthorizedHandler(() => setAuth((a) => ({ ...a, user: null }))), []);

  const reload = useCallback(async () => {
    const [b, cards] = await Promise.all([api.get('/api/bootstrap'), api.get('/api/cards')]);
    setData({ people: b.people, projects: b.projects, tags: b.tags, template: b.template, cards });
  }, []);
  useEffect(() => { if (auth.user) reload().catch(() => {}); }, [auth.user, reload]);

  const logout = async () => {
    await api.post('/api/auth/logout').catch(() => {});
    setData({ people: [], projects: [], tags: [], template: null, cards: [] });
    setOpenId(null);
    setAuth((a) => ({ ...a, user: null }));
  };

  const cards = data.cards;
  const counts = useMemo(() => {
    const t = today();
    const act = cards.filter((c) => c.kind === 'task' && !c.archived);
    const follow = act.filter((c) => c.due_date && c.due_date <= t).length;
    const wait = act.filter((c) => c.status === 'gefragt').length;
    const annOpen = cards.filter((c) => c.kind === 'ann' && !c.archived);
    const annSoon = annOpen.filter((c) => diff(annKey(c)) <= 3).length;
    return {
      heute: follow + annSoon + wait,
      aufgaben: act.length,
      ann: annOpen.length,
      agenda: cards.filter((c) => c.kind === 'agenda' && !c.archived).length,
      themen: cards.filter((c) => c.kind === 'article').length,
      infos: cards.filter((c) => c.kind === 'info').length,
      archiv: cards.filter((c) => c.archived).length,
      personen: data.people.filter((p) => !p.archived).length,
      projekte: data.projects.filter((p) => !p.archived).length,
    };
  }, [cards, data.people, data.projects]);

  if (auth.loading) return null;
  if (!auth.user) return <Login hasUsers={auth.hasUsers} onDone={checkAuth} />;

  const ctx = {
    ...data, user: auth.user, reload, view, setView,
    openCard: setOpenId, openNew: (t) => setNewType(t || 'task'),
    filters, setFilters, logout,
  };

  const NAV = [
    ['heute', 'Heute'], ['aufgaben', 'Aufgaben'], ['ann', 'Bekanntmachungen'], ['agenda', 'Ältestenbesprechung'],
    ['themen', 'Themen und Artikel', 'Nachschlagen'], ['infos', 'Infos und Dokumente'],
    ['archiv', 'Archiv', 'Verwaltung'], ['personen', 'Personen'], ['projekte', 'Projekte'], ['vorlage', 'E-Mail-Vorlage', null, true], ['sicherung', 'Sicherung', null, true], ['konto', 'Konto', null, true],
  ];
  const typeForView = { ann: 'ann', agenda: 'agenda', themen: 'article', infos: 'info' };
  const V = { heute: Today, aufgaben: Tasks, ann: Announcements, agenda: Agenda, themen: Articles, infos: Infos, archiv: Archive, personen: People, projekte: Projects, vorlage: Template, sicherung: Backup, konto: Account }[view];
  const [title, sub] = HEADS[view];

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <div className="topbar">
          <button className="iconbtn" aria-label="Menü öffnen" aria-expanded={menuOpen} aria-controls="seitenmenue" onClick={() => setMenuOpen(true)}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1C1F23" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <Logo size={32} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.1 }}>Spandau-<span style={{ color: '#0E6B73' }}>Ost</span></div>
            <div className="muted small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
          </div>
          <button className="iconbtn pri" aria-label="Neu erfassen" onClick={() => setNewType(typeForView[view] || 'task')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
        {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <aside id="seitenmenue" className={`side ${menuOpen ? 'open' : ''}`}>
          <div className="row" style={{ padding: '0 12px 18px', gap: 12, flexWrap: 'nowrap' }}>
            <Logo size={40} />
            <div>
              <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1 }}>Spandau-<span style={{ color: '#0E6B73' }}>Ost</span></div>
              <div className="muted small" style={{ marginTop: 4 }}>Ältesten-Cockpit</div>
            </div>
          </div>
          {NAV.map(([k, label, sep, nocount]) => (
            <div key={k}>
              {sep && <div className="sep">{sep}</div>}
              <button className={`nav ${view === k ? 'navon' : ''}`} onClick={() => { setView(k); setMenuOpen(false); }}>
                <span>{label}</span>
                {!nocount && (
                  <span className="chip" style={{ minHeight: 22, padding: '0 8px', background: view === k ? '#fff' : '#ECEBE6', color: view === k ? '#0B5258' : '#3D434B' }}>{counts[k]}</span>
                )}
              </button>
            </div>
          ))}
          <div style={{ flex: 1 }} />
          <div className="muted small" style={{ padding: '14px 12px 0', borderTop: '1px solid #E3E1DA', lineHeight: 1.5 }}>
            Angemeldet als {auth.user.username}<br />
            <button className="link" onClick={logout}>Abmelden</button>
          </div>
        </aside>
        <main className="main">
          <header className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h1 className="ttl">{title}</h1>
              <p className="muted" style={{ marginTop: 4, fontSize: 15 }}>{sub}</p>
            </div>
            <button className="btn pri hide-m" onClick={() => setNewType(typeForView[view] || 'task')}>+ Neu erfassen</button>
          </header>
          <V />
        </main>
        {openId && <CardModal id={openId} onClose={() => setOpenId(null)} />}
        {newType && <NewModal initial={newType} onClose={() => setNewType(null)} />}
      </div>
    </Ctx.Provider>
  );
}
