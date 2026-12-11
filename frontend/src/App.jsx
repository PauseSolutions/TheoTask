import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, setUnauthorizedHandler, setOfflineHandler } from './api.js';
import { Ctx, Logo } from './ctx.jsx';
import Login from './Login.jsx';
import CardModal from './CardModal.jsx';
import NewModal from './NewModal.jsx';
import FollowUp from './FollowUp.jsx';
import Search from './Search.jsx';
import { useActions } from './actions.js';
import Today from './views/Today.jsx';
import Tasks from './views/Tasks.jsx';
import Announcements from './views/Announcements.jsx';
import Agenda from './views/Agenda.jsx';
import Articles from './views/Articles.jsx';
import Infos from './views/Infos.jsx';
import Archive from './views/Archive.jsx';
import People from './views/People.jsx';
import Projects from './views/Projects.jsx';
import ProjectDetail from './views/ProjectDetail.jsx';
import Calendar from './views/Calendar.jsx';
import ProjectEvents from './views/ProjectEvents.jsx';
import Template from './views/Template.jsx';
import Account from './views/Account.jsx';
import Backup from './views/Backup.jsx';
import { HEADS, SEARCH_VIEWS, routeFromHash, newOfView, navCounts } from './nav.js';
import TopBar from './shell/TopBar.jsx';
import Sidebar from './shell/Sidebar.jsx';
import PageHeader from './shell/PageHeader.jsx';
import TabBar from './shell/TabBar.jsx';
import { OfflineBanner, Toast } from './shell/Banners.jsx';

export default function App() {
  const [auth, setAuth] = useState({ loading: true, hasUsers: true, user: null });
  const [data, setData] = useState({ people: [], projects: [], rubrics: [], template: null, meeting_day: 4, followup: null, congregation: '', cards: [] });
  // Die Seite steht in der Adresse (z. B. /#/aufgaben), damit Neuladen und Zurück-Taste dort bleiben
  const [route, setRoute] = useState(routeFromHash);
  const view = route.view;
  const viewParam = route.param;
  const setView = useCallback((k, param = null) => {
    if (!HEADS[k]) return;
    setRoute({ view: k, param });
    const h = param ? `#/${k}/${param}` : `#/${k}`;
    if (window.location.hash !== h) window.location.hash = h.slice(1);
  }, []);
  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [openId, setOpenId] = useState(null);
  const [newType, setNewType] = useState(null); // { type, preset }
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toastItem, setToastItem] = useState(null);
  const [offline, setOffline] = useState(false);
  const [taskFilter, setTaskFilter] = useState(null);
  const [followFor, setFollowFor] = useState(null);
  // Diskret-Modus: vertrauliche Aufgaben zeigen in den Übersichten keinen Titel. Wird im Browser gemerkt.
  const [discreet, setDiscreetS] = useState(() => { try { return localStorage.getItem('theotask.discreet') === '1'; } catch { return false; } });
  const setDiscreet = (v) => { setDiscreetS(v); try { localStorage.setItem('theotask.discreet', v ? '1' : '0'); } catch { /* egal */ } };
  const timer = useRef(null);

  const toast = useCallback((t) => {
    clearTimeout(timer.current);
    setToastItem(t);
    timer.current = setTimeout(() => setToastItem(null), t.action ? 8000 : 3500);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const congTitle = data.congregation || auth.congregation;
  useEffect(() => { document.title = congTitle ? `${congTitle} · Cockpit` : 'Cockpit'; }, [congTitle]);

  const checkAuth = useCallback(async () => {
    try {
      const s = await api.get('/api/auth/status');
      setAuth({ loading: false, hasUsers: s.hasUsers, user: s.user, congregation: s.congregation || '' });
    } catch (e) {
      // Kein Netz oder Server aus: nicht so tun, als wäre man abgemeldet
      setAuth({ loading: false, hasUsers: true, user: null, down: !!e?.offline });
    }
  }, []);
  useEffect(() => { checkAuth(); }, [checkAuth]);
  useEffect(() => setUnauthorizedHandler(() => setAuth((a) => ({ ...a, user: null }))), []);
  useEffect(() => { setOfflineHandler(setOffline); }, []);

  const reload = useCallback(async () => {
    const [b, cards] = await Promise.all([api.get('/api/bootstrap'), api.get('/api/cards')]);
    if (b.user) setAuth((a) => (a.user && a.user.person_id !== b.user.person_id ? { ...a, user: { ...a.user, person_id: b.user.person_id } } : a));
    setData({ people: b.people, projects: b.projects, rubrics: b.rubrics || [], template: b.template, meeting_day: b.meeting_day ?? 4, followup: b.followup, congregation: b.congregation || '', cards });
  }, []);
  useEffect(() => { if (auth.user) reload().catch(() => {}); }, [auth.user, reload]);

  // Tastenkürzel: n = neu, / = Suche (nicht beim Tippen in Feldern)
  const anyModal = !!(openId || newType || searching || followFor);
  useEffect(() => {
    if (!auth.user) return undefined;
    const onKey = (e) => {
      const el = e.target;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if (typing || anyModal || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/' && SEARCH_VIEWS.includes(view)) { e.preventDefault(); setSearching(true); }
      if (e.key === 'v') { e.preventDefault(); setDiscreet(!discreet); }
      if (e.key === 'n') { e.preventDefault(); setNewType(newOfView(view, viewParam)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [auth.user, anyModal, view, viewParam, discreet]);

  const logout = async () => {
    await api.post('/api/auth/logout').catch(() => {});
    setData({ people: [], projects: [], rubrics: [], template: null, cards: [] });
    setOpenId(null);
    setAuth((a) => ({ ...a, user: null }));
  };

  const cards = data.cards;
  const counts = useMemo(() => navCounts(cards, data.people, data.projects), [cards, data.people, data.projects]);

  const actions = useActions({ reload, toast, meetingDay: data.meeting_day });

  if (auth.loading) return null;
  if (!auth.user && auth.down) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
        <div className="col" style={{ gap: 14, alignItems: 'center', maxWidth: 380 }}>
          <Logo size={56} />
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Keine Verbindung zum Server</h1>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.5 }}>Prüfe das Netz oder ob der Server läuft. Deine Daten sind sicher auf dem Server.</p>
          <button className="btn pri" onClick={() => { setAuth((a) => ({ ...a, loading: true })); checkAuth(); }}>Erneut versuchen</button>
        </div>
      </div>
    );
  }
  if (!auth.user) return <Login hasUsers={auth.hasUsers} congregation={auth.congregation} onDone={checkAuth} />;

  const ctx = {
    ...data, user: auth.user, me: data.people.find((p) => p.id === auth.user.person_id) || null,
    setMe: async (pid) => { await api.put('/api/me/person', { person_id: pid }); await checkAuth(); },
    openFollowUp: (personId, candidates) => setFollowFor({ personId, candidates: candidates || [personId] }), reload, view, viewParam, setView, toast, actions, taskFilter, setTaskFilter, discreet, setDiscreet,
    openCard: setOpenId, openNew: (t, preset) => setNewType({ type: t || 'task', preset: preset || null }), openSearch: () => setSearching(true), logout,
  };

  const V = { heute: Today, aufgaben: Tasks, ann: Announcements, agenda: Agenda, themen: Articles, infos: Infos, archiv: Archive, personen: People, projekte: Projects, projekt: ProjectDetail, projekttermine: ProjectEvents, kalender: Calendar, vorlage: Template, sicherung: Backup, konto: Account }[view];
  const title = HEADS[view][0];

  const onNew = () => setNewType(newOfView(view, viewParam));

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <TopBar title={title} onMenu={() => setMenuOpen(true)} />
        <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} counts={counts} />
        <main className="main">
          <PageHeader onNew={onNew} />
          <V />
        </main>
        <TabBar counts={counts} onNew={onNew} onMenu={() => setMenuOpen(true)} />
        {offline && <OfflineBanner onRetry={() => reload().then(() => setOffline(false)).catch(() => {})} />}
        {openId && <CardModal id={openId} onClose={() => setOpenId(null)} />}
        {newType && <NewModal key={`${newType.type}${newType.preset?.event_date || ''}${newType.preset?.project_id || ''}`} initial={newType.type} preset={newType.preset} onClose={() => setNewType(null)} />}
        {followFor && data.followup && <FollowUp personId={followFor.personId} candidates={followFor.candidates} onClose={() => setFollowFor(null)} />}
        {searching && <Search onClose={() => setSearching(false)} />}
        {toastItem && <Toast item={toastItem} onClose={() => setToastItem(null)} />}
      </div>
    </Ctx.Provider>
  );
}
