import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, setUnauthorizedHandler, setOfflineHandler } from './api.js';
import { Ctx, Logo, BrandName } from './ctx.jsx';
import { Icon, IconButton } from './icons.jsx';
import { Popover } from './dates.jsx';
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
import { today, diff, annKey } from './util.js';

const HEADS = {
  heute: ['Heute', 'Das steht für dich an.'],
  aufgaben: ['Aufgaben', 'Wer macht was bis wann. Oben tippen, die Liste filtert sofort.'],
  ann: ['Bekanntmachungen', 'Was angesagt werden muss, und wann.'],
  agenda: ['Ältestenbesprechung', 'Punkte für die Agenda sammeln, abhaken, Aufgaben daraus machen.'],
  themen: ['Themen und Artikel', 'Artikel von wol.jw.org und jw.org, nach Thema sortiert.'],
  infos: ['Infos', 'Listen, Anweisungen, Zugänge und Notizen aus Projekten, die du oft brauchst.'],
  archiv: ['Archiv', 'Alles Erledigte an einem Ort. Ein Tipp holt eine Karte zurück.'],
  personen: ['Personen', 'Älteste, DAG und andere anlegen. Archivierte Personen verschwinden aus der Auswahl, bleiben aber auf alten Karten stehen.'],
  projekte: ['Projekte', 'Alles zu einem Vorhaben an einem Ort: Aufgaben, Notizen und Termine.'],
  projekt: ['Projekt', 'Alle Aufgaben, Notizen und Termine dieses Projekts.'],
  projekttermine: ['Termine', 'Alle Termine eines Projekts als Liste.'],
  kalender: ['Kalender', 'Projekte, Termine, Aufgaben und Bekanntmachungen im Monat.'],
  vorlage: ['Einstellungen', 'Wann ist Zusammenkunft, und wie der Text für die Rundmail gebaut wird.'],
  sicherung: ['Sicherung', 'Alle Daten und Anhänge sichern oder wiederherstellen, damit nichts verloren geht.'],
  konto: ['Konto', 'Passwort ändern und abmelden.'],
};

// [Schlüssel, Beschriftung, Symbol, Abschnittstitel davor, ohne Zähler]
const NAV = [
  ['heute', 'Heute', 'home'], ['aufgaben', 'Aufgaben', 'tasks'], ['projekte', 'Projekte', 'briefcase'], ['kalender', 'Kalender', 'calendar', null, true],
  ['ann', 'Bekanntmachungen', 'megaphone'], ['agenda', 'Ältestenbesprechung', 'meeting'],
  ['themen', 'Themen und Artikel', 'book', 'Nachschlagen'], ['infos', 'Infos', 'folder'],
  ['archiv', 'Archiv', 'archive', 'Verwaltung'], ['personen', 'Personen', 'people'],
  ['vorlage', 'Einstellungen', 'gear', null, true], ['sicherung', 'Sicherung', 'shield', null, true],
];
const TYPE_FOR_VIEW = { ann: 'ann', agenda: 'agenda', themen: 'article', infos: 'info', kalender: 'event' };
// Suche gibt es nur auf Seiten mit Karten, nicht in der Verwaltung
const SEARCH_VIEWS = ['heute', 'aufgaben', 'projekte', 'projekt', 'projekttermine', 'kalender', 'ann', 'agenda', 'themen', 'infos', 'archiv'];

export default function App() {
  const [auth, setAuth] = useState({ loading: true, hasUsers: true, user: null });
  const [data, setData] = useState({ people: [], projects: [], rubrics: [], template: null, meeting_day: 4, followup: null, congregation: '', cards: [] });
  // Die Seite steht in der Adresse (z. B. /#/aufgaben), damit Neuladen und Zurück-Taste dort bleiben
  // Adresse: /#/aufgaben, oder mit Nummer: /#/projekt/7 (ein einzelnes Projekt)
  const fromHash = () => { const [k, p] = window.location.hash.replace(/^#\/?/, '').split('/'); return HEADS[k] ? { view: k, param: /^\d+$/.test(p || '') ? Number(p) : null } : { view: 'heute', param: null }; };
  const [route, setRoute] = useState(fromHash);
  const view = route.view;
  const viewParam = route.param;
  const setView = useCallback((k, param = null) => {
    if (!HEADS[k]) return;
    setRoute({ view: k, param });
    const h = param ? `#/${k}/${param}` : `#/${k}`;
    if (window.location.hash !== h) window.location.hash = h.slice(1);
  }, []);
  useEffect(() => {
    const onHash = () => setRoute(fromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const [openId, setOpenId] = useState(null);
  const [newType, setNewType] = useState(null); // { type, preset }
  // Was „Neu erfassen“ auf der aktuellen Seite anlegt: im Kalender einen Termin, in einem Projekt eine Aufgabe dieses Projekts
  const newOfViewState = () => ({ type: view === 'projekttermine' ? 'event' : (TYPE_FOR_VIEW[view] || 'task'), preset: (view === 'projekt' || view === 'projekttermine' || view === 'kalender') && viewParam ? { project_id: viewParam } : null });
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
      if (e.key === 'n') { e.preventDefault(); setNewType(newOfViewState()); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [auth.user, anyModal, view, viewParam, discreet]); // eslint-disable-line react-hooks/exhaustive-deps

  const logout = async () => {
    await api.post('/api/auth/logout').catch(() => {});
    setData({ people: [], projects: [], rubrics: [], template: null, cards: [] });
    setOpenId(null);
    setAuth((a) => ({ ...a, user: null }));
  };

  const cards = data.cards;
  const counts = useMemo(() => {
    const t = today();
    const act = cards.filter((c) => c.kind === 'task' && !c.archived);
    const dueNow = act.filter((c) => c.due_date && c.due_date <= t).length; // fällige und überfällige Aufgaben, wie auf Heute (Für mich + Nachfassen)
    const annOpen = cards.filter((c) => c.kind === 'ann' && !c.archived);
    const annSoon = annOpen.filter((c) => diff(annKey(c)) <= 3).length;
    return {
      heute: dueNow + annSoon, // dieselbe Zahl wie auf der Heute-Seite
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
  // Auf der Seite eines Projekts steht der Projektname als Titel
  const [title, sub] = view === 'projekt' ? [HEADS.projekt[0], HEADS.projekt[1]] : HEADS[view];
  const navOn = (k) => view === k || (k === 'projekte' && (view === 'projekt' || view === 'projekttermine'));
  const newOfView = () => setNewType(newOfViewState());
  const canSearch = SEARCH_VIEWS.includes(view);

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <div className="topbar">
          <IconButton icon="menu" label="Menü öffnen" onClick={() => setMenuOpen(true)} size={24} />
          <Logo size={32} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div><BrandName name={data.congregation} size={17} /></div>
            <div className="muted small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
          </div>
          <IconButton icon={discreet ? 'eyeOff' : 'eye'} label={discreet ? 'Vertrauliches ist verborgen. Antippen zum Einblenden' : 'Vertrauliches verbergen'} pressed={discreet} onClick={() => setDiscreet(!discreet)} />
          {canSearch && <IconButton icon="search" label="Suchen" onClick={() => setSearching(true)} />}
        </div>
        {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <aside id="seitenmenue" className={`side ${menuOpen ? 'open' : ''}`}>
          <div className="row" style={{ padding: '0 12px 18px', gap: 12, flexWrap: 'nowrap' }}>
            <Logo size={40} />
            <div>
              <div><BrandName name={data.congregation} size={20} /></div>
              <div className="muted small" style={{ marginTop: 4 }}>Cockpit</div>
            </div>
          </div>
          {NAV.map(([k, label, icon, sep, nocount]) => (
            <div key={k}>
              {sep && <div className="sep">{sep}</div>}
              <button className={`nav ${navOn(k) ? 'navon' : ''}`} onClick={() => { setView(k); setMenuOpen(false); }}>
                <span className="navi"><Icon n={icon} size={20} />{label}</span>
                {!nocount && counts[k] > 0 && (
                  <span className="chip" style={{ minHeight: 22, padding: '0 8px', background: navOn(k) ? '#fff' : '#ECEBE6', color: navOn(k) ? '#0B5258' : '#3D434B' }}>{counts[k]}</span>
                )}
              </button>
            </div>
          ))}
          <div style={{ flex: 1 }} />
          <div className="usermenu">
            <Popover align="left" up trigger={({ toggle, open }) => (
              <button type="button" className={`ubtn ${view === 'konto' ? 'on' : ''}`} aria-expanded={open} aria-haspopup="menu" onClick={toggle}>
                <span className="uav" aria-hidden="true">{(auth.user.username[0] || '?').toUpperCase()}</span>
                <span style={{ minWidth: 0, textAlign: 'left' }}>
                  <strong style={{ display: 'block', fontSize: 15, lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis' }}>{auth.user.username.replace(/^./, (c) => c.toUpperCase())}</strong>
                  <span className="muted small">Mein Konto</span>
                </span>
                <Icon n="chevU" size={16} style={{ marginLeft: 'auto', color: '#5A616B', transform: open ? 'rotate(180deg)' : 'none' }} />
              </button>
            )}>
              {({ close }) => (
                <div className="col" role="menu" style={{ gap: 2 }}>
                  <button type="button" role="menuitem" className="prow" style={{ justifyContent: 'flex-start', gap: 12 }} onClick={() => { close(); setView('konto'); setMenuOpen(false); }}><Icon n="lock" size={18} />Passwort ändern</button>
                  <button type="button" role="menuitem" className="prow" style={{ justifyContent: 'flex-start', gap: 12 }} onClick={() => { close(); logout(); }}><Icon n="logout" size={18} />Abmelden</button>
                </div>
              )}
            </Popover>
            <IconButton icon="logout" label="Abmelden" onClick={logout} />
          </div>
        </aside>
        <main className="main">
          <header className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ flex: '1 1 320px', minWidth: 0 }}>
              <h1 className="ttl">{title}</h1>
              <p className="muted" style={{ marginTop: 4, fontSize: 15 }}>{sub}</p>
            </div>
            <div className="row hide-m" style={{ gap: 8, flex: 'none' }}>
              <button className={`ib txt ${discreet ? 'on' : ''}`} aria-pressed={discreet} onClick={() => setDiscreet(!discreet)} title="Vertrauliche Aufgaben in den Listen verbergen (Taste v)"><Icon n={discreet ? 'eyeOff' : 'eye'} size={18} />{discreet ? 'Vertrauliches verborgen' : 'Vertrauliches verbergen'}</button>
              {canSearch && <button className="ib txt" onClick={() => setSearching(true)} aria-label="Suchen (Taste /)" title="Suchen (Taste /)"><Icon n="search" size={18} />Suchen <span className="kbd" aria-hidden="true">/</span></button>}
              <button className="ib go txt" style={{ minHeight: 44, padding: '0 18px' }} onClick={newOfView} aria-label="Neu erfassen (Taste n)" title="Neu erfassen (Taste n)"><Icon n="plus" size={20} />Neu erfassen</button>
            </div>
          </header>
          <V />
        </main>
        <nav className="tabbar" aria-label="Hauptnavigation">
          {[['heute', 'Heute', 'home'], ['aufgaben', 'Aufgaben', 'tasks']].map(([k, l, ic]) => (
            <button key={k} type="button" className={view === k ? 'on' : ''} aria-current={view === k ? 'page' : undefined} onClick={() => setView(k)}>
              <Icon n={ic} size={24} /><span>{l}</span>{counts[k] > 0 && <b>{counts[k]}</b>}
            </button>
          ))}
          <button type="button" className="tab-plus" aria-label="Neu erfassen" onClick={newOfView}><Icon n="plus" size={28} /></button>
          <button type="button" className={view === 'ann' ? 'on' : ''} aria-current={view === 'ann' ? 'page' : undefined} onClick={() => setView('ann')}>
            <Icon n="megaphone" size={24} /><span>Ansagen</span>{counts.ann > 0 && <b>{counts.ann}</b>}
          </button>
          <button type="button" className={!['heute', 'aufgaben', 'ann'].includes(view) ? 'on' : ''} onClick={() => setMenuOpen(true)}>
            <Icon n="menu" size={24} /><span>Mehr</span>
          </button>
        </nav>
        {offline && (
          <div role="alert" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 80, background: '#8A4200', color: '#fff', padding: '10px 16px', display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', fontSize: 15, fontWeight: 600 }}>
            <span>Keine Verbindung zum Server. Läuft er noch?</span>
            <button className="btn" style={{ minHeight: 36 }} onClick={() => reload().then(() => setOffline(false)).catch(() => {})}>Erneut versuchen</button>
          </div>
        )}
        {openId && <CardModal id={openId} onClose={() => setOpenId(null)} />}
        {newType && <NewModal key={`${newType.type}${newType.preset?.event_date || ''}${newType.preset?.project_id || ''}`} initial={newType.type} preset={newType.preset} onClose={() => setNewType(null)} />}
        {followFor && data.followup && <FollowUp personId={followFor.personId} candidates={followFor.candidates} onClose={() => setFollowFor(null)} />}
        {searching && <Search onClose={() => setSearching(false)} />}
        {toastItem && (
          <div className="toast" role="status" aria-live="polite">
            <span>{toastItem.text}</span>
            {toastItem.action && <button onClick={() => { const f = toastItem.onAction; setToastItem(null); f?.(); }}>{toastItem.action}</button>}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
