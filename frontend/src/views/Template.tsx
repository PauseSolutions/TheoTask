import { useEffect, useState } from 'react';
import type { EmailTemplate } from '../../../shared/types.ts';
import { api } from '../api.ts';
import { useApp, Chip } from '../ctx.tsx';
import { BLUE, today, addDays, WEEKDAY_NAMES } from '../util.ts';
import { buildMail } from '../mail.ts';
import MailEditor from '../MailEditor.tsx';
import WhoAmI from '../WhoAmI.tsx';

const DEFAULT = { head: 'Liebe Geschwister,\n\nhier die Ansagen für die kommende Zeit:', item: '• {titel}, Ansage am {ansage}\n{text}', foot: 'Herzliche Grüße' };

// Das Ereignis, mit dem der Browser das Installieren anbietet (nicht in allen Typdateien enthalten)
interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<unknown> }

// Als App installieren: Chrome/Edge bieten einen Knopf, Safari (Mac und iPhone) geht über das Teilen-Menü
function InstallCard() {
  const [ev, setEv] = useState<InstallPromptEvent | null>(null);
  const [done, setDone] = useState(false);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone;
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setEv(e as InstallPromptEvent); };
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', () => setDone(true));
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);
  const secure = window.isSecureContext;
  return (
    <section className="card col" style={{ padding: 20, gap: 12, marginBottom: 20 }}>
      <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Als App installieren</h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>Dann startet das Cockpit wie eine App mit eigenem Symbol und ohne Browserleiste, auf Mac, iPhone und iPad.</p></div>
      {standalone || done ? <div className="banner">Du nutzt das Cockpit schon als App.</div> : (
        <>
          {ev && <div><button type="button" className="btn pri" onClick={async () => { ev.prompt(); await ev.userChoice; setEv(null); }}>App jetzt installieren</button></div>}
          <div className="col" style={{ gap: 8, fontSize: 14, lineHeight: 1.55 }}>
            <div><strong>iPhone und iPad (Safari):</strong> Teilen-Symbol antippen, dann „Zum Home-Bildschirm“ und „Hinzufügen“.</div>
            <div><strong>Mac (Safari):</strong> Menü „Ablage“, dann „Zum Dock hinzufügen“.</div>
            <div><strong>Mac oder Windows (Chrome, Edge):</strong> Symbol „Installieren“ rechts in der Adresszeile oder der Knopf oben.</div>
          </div>
          {!secure && <p className="muted small" style={{ lineHeight: 1.5 }}>Hinweis: Diese Adresse ist nicht verschlüsselt (kein HTTPS). Das Symbol auf dem Home-Bildschirm klappt trotzdem, das Zwischenspeichern der Oberfläche für schnelleren Start geht aber erst mit HTTPS, wie auf deinem Server im Proxmox-Container.</p>}
        </>
      )}
    </section>
  );
}

export default function Template() {
  const { template, reload, cards, meeting_day: md } = useApp();
  const { followup, congregation } = useApp();
  const [cong, setCong] = useState(congregation || '');
  const [congSaved, setCongSaved] = useState('');
  useEffect(() => { setCong(congregation || ''); }, [congregation]);
  const saveCong = async () => { await api.put('/api/settings/congregation', { name: cong.trim() }); await reload(); setCongSaved('Gespeichert.'); setTimeout(() => setCongSaved(''), 2500); };
  const [fu, setFu] = useState(followup || { subject: '', one: '', many: '' });
  const [fuSaved, setFuSaved] = useState('');
  useEffect(() => { if (followup) setFu(followup); }, [followup]);
  const saveFu = async () => { await api.put('/api/settings/followup_template', fu); await reload(); setFuSaved('Gespeichert.'); setTimeout(() => setFuSaved(''), 2500); };
  const setDay = async (day: number) => { await api.put('/api/settings/meeting_day', { day }); await reload(); };
  const [t, setT] = useState(template || DEFAULT);
  const [saved, setSaved] = useState('');
  useEffect(() => { if (template) setT(template); }, [template]);

  const sample = (() => {
    const real = cards.filter((c) => c.kind === 'ann' && !c.archived).slice(0, 2);
    return real.length ? real : [
      { title: 'Beispiel einer Bekanntmachung', announce_date: addDays(today(), 7), note: 'Ein Satz mit mehr Details.' },
      { title: 'Noch ein Beispiel', announce_date: addDays(today(), 14), note: '' },
    ];
  })();
  const save = async () => { await api.put('/api/settings/email_template', t); await reload(); setSaved('Gespeichert.'); setTimeout(() => setSaved(''), 2500); };
  const [rev, setRev] = useState(0); // erzwingt neues Laden der Editoren nach „Standardvorlage laden“
  const field = (k: keyof EmailTemplate, label: string) => (
    <div className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>{label}
      <MailEditor key={`${k}-${rev}`} value={t[k]} label={label} onChange={(v) => setT((o) => ({ ...o, [k]: v }))} />
    </div>
  );
  return (
    <>
    <section className="card col" style={{ padding: 20, gap: 12, marginBottom: 20 }}>
      <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Name der Versammlung</h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>Erscheint auf der Anmeldeseite, in der Kopfzeile und im Fenstertitel. Das letzte Wort wird farbig hervorgehoben.</p></div>
      <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
        <input className="inp" aria-label="Name der Versammlung" maxLength={60} value={cong} onChange={(e) => setCong(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
        <button className="btn pri" onClick={saveCong} disabled={!cong.trim() || cong.trim() === congregation}>Speichern</button>
      </div>
      {congSaved && <div className="banner" style={{ padding: '6px 12px', alignSelf: 'flex-start' }}>{congSaved}</div>}
    </section>
    <div style={{ marginBottom: 20 }}><WhoAmI /></div>
    <InstallCard />
    <section className="card col" style={{ padding: 20, gap: 12, marginBottom: 20 }}>
      <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Wann ist Zusammenkunft?</h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>Bekanntmachungen werden immer unter der Woche zur Zusammenkunft angesagt. Neue bekommen automatisch den nächsten Termin, und beim Archivieren gelten sie als an diesem Tag angesagt.</p></div>
      <div className="seg" role="group" aria-label="Tag der Zusammenkunft" style={{ flexWrap: 'wrap', alignSelf: 'flex-start' }}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => <button key={d} type="button" className={md === d ? 'on' : ''} aria-pressed={md === d} onClick={() => setDay(d)}>{WEEKDAY_NAMES[d]}</button>)}
      </div>
    </section>
    <section className="card col" style={{ padding: 20, gap: 12, marginBottom: 20 }}>
      <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Nachfragen bei Beteiligten</h2>
        <p className="muted" style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>Du fragst pro Person nach, wie ihre Aufgaben stehen. Hat sie nur eine, gilt die erste Vorlage, bei mehreren die zweite. Du kannst den Text vor dem Senden noch ändern.</p></div>
      <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>Nachricht bei einer Aufgabe
        <textarea className="ta" style={{ minHeight: 130 }} maxLength={5000} value={fu.one} onChange={(e) => setFu({ ...fu, one: e.target.value })} /></label>
      <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600 }}>Nachricht bei mehreren Aufgaben
        <textarea className="ta" style={{ minHeight: 160 }} maxLength={5000} value={fu.many} onChange={(e) => setFu({ ...fu, many: e.target.value })} /></label>
      <div className="row" style={{ gap: 6 }}>{['{name}', '{aufgabe}', '{liste}', '{ich}'].map((p) => <Chip key={p} c={BLUE}>{p}</Chip>)}<span className="muted small">Name, die eine Aufgabe, Liste aller gewählten Aufgaben, dein Name</span></div>
      <div className="row" style={{ gap: 10 }}><button className="btn pri" onClick={saveFu} disabled={!fu.one.trim() || !fu.many.trim()}>Speichern</button>{fuSaved && <span className="banner" style={{ padding: '6px 12px' }}>{fuSaved}</span>}</div>
    </section>
    <div className="row" style={{ alignItems: 'flex-start', gap: 20 }}>
      <section className="card col" style={{ flex: '1 1 380px', minWidth: 0, padding: 20, gap: 16 }}>
        {field('head', 'Anfang der E-Mail')}
        {field('item', 'Zeile je Bekanntmachung')}
        {field('foot', 'Ende der E-Mail')}
        <div>
          <div className="muted small" style={{ fontWeight: 700, marginBottom: 8 }}>Platzhalter für die Zeile</div>
          <div className="row" style={{ gap: 6 }}>{['{titel}', '{ansage}', '{text}'].map((p) => <Chip key={p} c={BLUE}>{p}</Chip>)}</div>
          <p className="muted small" style={{ marginTop: 8, lineHeight: 1.5 }}>Leere Platzhalter fallen samt ihrer Zeile weg. Mit F, K und U machst du Text fett, kursiv oder unterstrichen, das bleibt in der E-Mail erhalten.</p>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <button className="btn pri" onClick={save}>Vorlage speichern</button>
          <button className="btn" onClick={() => { setT(DEFAULT); setRev((r) => r + 1); }}>Standardvorlage laden</button>
          <span className="muted small">{saved}</span>
        </div>
      </section>
      <section className="card" style={{ flex: '1 1 380px', minWidth: 0, padding: 20, background: '#FAF9F6' }}>
        <h2 style={{ fontSize: 17, fontWeight: 700 }}>Vorschau</h2>
        <p className="muted small" style={{ margin: '2px 0 12px' }}>Mit {sample.length} aktuellen Bekanntmachungen</p>
        <div className="rt mail-prev" dangerouslySetInnerHTML={{ __html: buildMail(t, sample).html }} />
      </section>
    </div>
    </>
  );
}
