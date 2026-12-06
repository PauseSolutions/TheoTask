import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp, Chip } from '../ctx.jsx';
import { IconButton } from '../icons.jsx';
import { WARN, TEAL, fmtSize, stamp, diff } from '../util.js';

const when = (ts) => new Date(ts).toLocaleString('de-DE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Backup() {
  const { reload } = useApp();
  const [st, setSt] = useState(null);
  const [file, setFile] = useState(null);
  const [pw, setPw] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [delName, setDelName] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(() => api.get('/api/backup/status').then(setSt).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);

  async function createNow() {
    setErr(''); setMsg('');
    try { setSt(await api.post('/api/backup/create')); setMsg('Sicherung auf dem Server angelegt.'); } catch (e) { setErr(e.message); }
  }

  async function removeFile(name) {
    setErr(''); setMsg('');
    try { setSt(await api.del(`/api/backup/files/${name}`)); setDelName(null); setMsg('Sicherung gelöscht.'); } catch (e) { setErr(e.message); }
  }

  async function doImport(e) {
    e.preventDefault();
    setErr(''); setMsg(''); setBusy(true);
    try {
      const r = await api.importBackup(file, pw);
      const c = r.counts;
      setMsg(`Wiederhergestellt: ${c.cards} Karten, ${c.people} Personen, ${c.projects} Projekte, ${c.attachments} Anhänge.${c.missing_files ? ` ${c.missing_files} Anhänge fehlten in der Sicherung.` : ''} Vorher wurde automatisch "${r.safety_copy}" gesichert.`);
      setFile(null); setPw(''); setSure(false);
      await reload(); await load();
    } catch (er) { setErr(er.message); } finally { setBusy(false); }
  }

  const stale = st && (!st.last_export || diff(st.last_export.slice(0, 10)) < -7);
  return (
    <>
      <section className="card col" style={{ padding: '18px 20px', gap: 12, borderColor: stale ? '#E0A66A' : '#E3E1DA' }}>
        <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Sicherung herunterladen</h2>
          <p className="muted" style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>Eine ZIP-Datei mit allem: Karten, Personen, Projekte, Tags, Kommentare, Verlauf, E-Mail-Vorlage und alle Anhänge. Zugänge und Passwörter sind nicht enthalten.</p></div>
        {st && <div className="row" style={{ gap: 8 }}>
          <Chip c={TEAL}>{st.counts.cards} Karten</Chip><Chip c={TEAL}>{st.counts.people} Personen</Chip><Chip c={TEAL}>{st.counts.projects} Projekte</Chip><Chip c={TEAL}>{st.counts.attachments} Anhänge</Chip>
        </div>}
        {st && <p style={{ fontSize: 15, color: stale ? WARN[1] : '#3D434B', fontWeight: stale ? 600 : 400 }}>
          {st.last_export ? `Zuletzt heruntergeladen: ${when(st.last_export)}.` : 'Noch nie heruntergeladen.'}{stale ? ' Lade jetzt eine Sicherung herunter und lege sie außerhalb dieses Rechners ab.' : ''}</p>}
        <div><a className="btn pri" href="/api/backup/export" onClick={() => setTimeout(load, 2500)}>Sicherung herunterladen (ZIP)</a></div>
      </section>

      <section className="card col" style={{ padding: '18px 20px', gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Automatische Sicherungen auf dem Server</h2>
            <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>Einmal täglich, die letzten 14 bleiben. Sie liegen auf demselben Rechner wie die App, ersetzen also keine Kopie an anderer Stelle.</p></div>
          <button className="btn" onClick={createNow}>Jetzt sichern</button>
        </div>
        {st && st.files.length === 0 && <p className="muted" style={{ fontSize: 15 }}>Noch keine automatische Sicherung. Die erste entsteht kurz nach dem Start.</p>}
        {st && st.files.map((f) => (
          <div key={f.name} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid #EEECE6' }}>
            <div><div style={{ fontSize: 15, fontWeight: 600 }}>{when(f.created)}</div><div className="muted small">{f.kind === 'vor-import' ? 'Sicherheitskopie vor einem Import' : 'Automatisch'} · {fmtSize(f.size)}</div></div>
            <div className="row" style={{ gap: 8 }}>
              {delName === f.name
                ? <><button className="btn" style={{ color: '#A12A2A', borderColor: '#A12A2A' }} onClick={() => removeFile(f.name)}>Ja, löschen</button><button className="btn" onClick={() => setDelName(null)}>Abbrechen</button></>
                : <><a className="btn" href={`/api/backup/files/${f.name}`}>Herunterladen</a><IconButton icon="trash" label="Sicherung löschen" tone="danger" onClick={() => setDelName(f.name)} /></>}
            </div>
          </div>
        ))}
      </section>

      <form className="card col" style={{ padding: '18px 20px', gap: 14 }} onSubmit={doImport}>
        <div><h2 style={{ fontSize: 17, fontWeight: 700 }}>Wiederherstellen (Import)</h2>
          <p className="muted" style={{ fontSize: 14, marginTop: 2, lineHeight: 1.5 }}>Spielt eine Sicherungsdatei ein, zum Beispiel auf einem neuen Rechner oder nach einem Fehler.</p></div>
        <div className="warnbox">Achtung: Dabei werden <strong>alle aktuellen Daten ersetzt</strong>. Vorher legt TheoTask automatisch eine Sicherheitskopie an (siehe oben). Dein Zugang und dein Passwort bleiben unverändert.</div>
        <label className="btn" style={{ alignSelf: 'flex-start', minHeight: 44, cursor: 'pointer' }}>
          {file ? `Gewählt: ${file.name}` : 'Sicherungsdatei wählen (.zip)'}
          <input type="file" accept=".zip,application/zip" onChange={(e) => setFile(e.target.files?.[0] || null)} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
        </label>
        <label className="col" style={{ gap: 6, fontSize: 14, fontWeight: 600, maxWidth: 360 }}>Zur Bestätigung dein Passwort
          <input className="inp" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </label>
        <label className="row" style={{ gap: 8, fontSize: 14 }}><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} style={{ width: 20, height: 20, accentColor: '#0E6B73' }} />Ich weiß, dass alle aktuellen Daten ersetzt werden.</label>
        {err && <div className="err" role="alert">{err}</div>}
        {msg && <div className="banner">{msg}</div>}
        <div><button className="btn pri" type="submit" disabled={!file || !pw || !sure || busy}>{busy ? 'Wird eingespielt …' : 'Sicherung einspielen'}</button></div>
      </form>
    </>
  );
}
