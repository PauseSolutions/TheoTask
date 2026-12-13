import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, setUnauthorizedHandler, setOfflineHandler, type ApiError } from './api.ts';
import type { AuthStatus, Bootstrap, Card, CardKind, User } from '../../shared/types.ts';
import type { AppCtx, AppData, NewPreset, TaskFilterState, ToastItem, ViewKey } from './appTypes.ts';
import { Ctx, Logo } from './ctx.tsx';
import Login from './Login.tsx';
import CardModal from './CardModal.tsx';
import NewModal from './NewModal.tsx';
import FollowUp from './FollowUp.tsx';
import Search from './Search.tsx';
import { useActions } from './actions.ts';
import Today from './views/Today.tsx';
import Tasks from './views/Tasks.tsx';
import Announcements from './views/Announcements.tsx';
import Agenda from './views/Agenda.tsx';
import Articles from './views/Articles.tsx';
import Infos from './views/Infos.tsx';
import Archive from './views/Archive.tsx';
import People from './views/People.tsx';
import Projects from './views/Projects.tsx';
import ProjectDetail from './views/ProjectDetail.tsx';
import Calendar from './views/Calendar.tsx';
import ProjectEvents from './views/ProjectEvents.tsx';
import Template from './views/Template.tsx';
import Account from './views/Account.tsx';
import Backup from './views/Backup.tsx';
import { HEADS, SEARCH_VIEWS, routeFromHash, newOfView, navCounts } from './nav.ts';
import TopBar from './shell/TopBar.tsx';
import Sidebar from './shell/Sidebar.tsx';
import PageHeader from './shell/PageHeader.tsx';
import TabBar from './shell/TabBar.tsx';
import { OfflineBanner, Toast } from './shell/Banners.tsx';

// Anmeldung: loading = prüft noch, down = Server nicht erreichbar
interface AuthState { loading: boolean; hasUsers: boolean; user: User | null; congregation?: string; down?: boolean }
const EMPTY_DATA: AppData = { people: [], projects: [], rubrics: [], template: null, meeting_day: 4, followup: null, congregation: '', cards: [] };

export default function App() {
  const [auth, setAuth] = useState<AuthState>({ loading: true, hasUsers: true, user: null });
  const [data, setData] = useState<AppData>(EMPTY_DATA);
  // Die Seite steht in der Adresse (z. B. /#/aufgaben), damit Neuladen und Zurück-Taste dort bleiben
  const [route, setRoute] = useState(routeFromHash);
  const view = route.view;
  const viewParam = route.param;
  const setView = useCallback((k: ViewKey, param: number | null = null) => {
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
  const [openId, setOpenId] = useState<number | null>(null);
  const [newType, setNewType] = useState<{ type: CardKind; preset: NewPreset | null } | null>(null);
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toastItem, setToastItem] = useState<ToastItem | null>(null);
  const [offline, setOffline] = useState(false);
  const [taskFilter, setTaskFilter] = useState<TaskFilterState | null>(null);
  const [followFor, setFollowFor] = useState<{ personId: number; candidates: number[] } | null>(null);
  // Diskret-Modus: vertrauliche Aufgaben zeigen in den Übersichten keinen Titel. Wird im Browser gemerkt.
  const [discreet, setDiscreetS] = useState(() => { try { return localStorage.getItem('theotask.discreet') === '1'; } catch { return false; } });
  const setDiscreet = (v: boolean) => { setDiscreetS(v); try { localStorage.setItem('theotask.discreet', v ? '1' : '0'); } catch { /* egal */ } };
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toast = useCallback((t: ToastItem) => {
    clearTimeout(timer.current);
    setToastItem(t);
    timer.current = setTimeout(() => setToastItem(null), t.action ? 8000 : 3500);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const congTitle = data.congregation || auth.congregation;
  useEffect(() => { document.title = congTitle ? `${congTitle} · Cockpit` : 'Cockpit'; }, [congTitle]);

  const checkAuth = useCallback(async () => {
    try {
      const s = await api.get<AuthStatus>('/api/auth/status');
      setAuth({ loading: false, hasUsers: s.hasUsers, user: s.user, congregation: s.congregation || '' });
    } catch (e) {
      // Kein Netz oder Server aus: nicht so tun, als wäre man abgemeldet
      setAuth({ loading: false, hasUsers: true, user: null, down: !!(e as ApiError)?.offline });
    }
  }, []);
  useEffect(() => { checkAuth(); }, [checkAuth]);
  useEffect(() => setUnauthorizedHandler(() => setAuth((a) => ({ ...a, user: null }))), []);
  useEffect(() => { setOfflineHandler(setOffline); }, []);

  const reload = useCallback(async () => {
    const [b, cards] = await Promise.all([api.get<Bootstrap>('/api/bootstrap'), api.get<Card[]>('/api/cards')]);
    if (b.user) setAuth((a) => (a.user && a.user.person_id !== b.user.person_id ? { ...a, user: { ...a.user, person_id: b.user.person_id } } : a));
    setData({ people: b.people, projects: b.projects, rubrics: b.rubrics || [], template: b.template, meeting_day: b.meeting_day ?? 4, followup: b.followup, congregation: b.congregation || '', cards });
  }, []);
  useEffect(() => { if (auth.user) reload().catch(() => {}); }, [auth.user, reload]);

  // Tastenkürzel: n = neu, / = Suche (nicht beim Tippen in Feldern)
  const anyModal = !!(openId || newType || searching || followFor);
  useEffect(() => {
    if (!auth.user) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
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
    setData(EMPTY_DATA);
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
  if (!auth.user) return <Login hasUsers={auth.hasUsers} congregation={auth.congregation ?? ''} onDone={checkAuth} />;

  const user = auth.user;
  const ctx: AppCtx = {
    ...data, user, me: data.people.find((p) => p.id === user.person_id) || null,
    setMe: async (pid: number | null) => { await api.put('/api/me/person', { person_id: pid }); await checkAuth(); },
    openFollowUp: (personId: number, candidates?: number[]) => setFollowFor({ personId, candidates: candidates || [personId] }), reload, view, viewParam, setView, toast, actions, taskFilter, setTaskFilter, discreet, setDiscreet,
    openCard: setOpenId, openNew: (t?: CardKind, preset?: NewPreset | null) => setNewType({ type: t || 'task', preset: preset || null }), openSearch: () => setSearching(true), logout,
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
