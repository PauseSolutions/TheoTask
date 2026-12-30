# TheoTask · Cockpit

Selbst gehostete Web-App für die Aufgaben der Ältestenschaft: Aufgaben mit Wiedervorlage, Bekanntmachungen mit
E-Mail-Text aus Vorlage, Agenda für die Ältestenbesprechung, Artikel (Themen und Artikel), Infos, Projekte mit Notizen und Terminen, Kalender,
Personen, Archiv und Excel-Export. Die Oberfläche folgt dem UX-Design-Prototyp.

**Stack:** React (Vite) · Node.js/Express · PostgreSQL (im LXC-Container auf Proxmox, davor dein Reverse-Proxy)

## Sicherheit (kurz)

| Thema | Umsetzung |
|---|---|
| Start | Alles leer: keine Personen, Projekte, Karten und **kein Standard-Zugang** |
| Zugänge | Nur per Server-Befehl `theotask-user create-user <name>`, nicht über die Webseite. Passwort mind. 12 Zeichen |
| Passwörter | scrypt (N=32768) mit eigenem Salt, nie im Klartext, Prüfung in konstanter Zeit |
| Sitzungen | Zufälliges 256-Bit-Token im Cookie (`HttpOnly`, `SameSite=Strict`, `Secure`); in der Datenbank nur der SHA-256-Hash. 14 Tage gleitend, Abmelden löscht sie serverseitig |
| Durchprobieren | Sperre nach 5 Fehlversuchen (pro IP und Name, wächst bis 1 h), Reverse-Proxy kann zusätzlich begrenzen |
| Zugriff | **Jede** Route außer Anmeldung verlangt eine gültige Sitzung, auch Dateien und Excel-Export |
| CSRF | `SameSite=Strict`, Pflicht-Header bei Schreibzugriffen und Origin-Prüfung |
| Eingaben | Alle Felder werden einzeln geprüft (Typ, Länge, erlaubte Werte), SQL nur mit Parametern |
| Anhänge | Zufällige Dateinamen außerhalb des Web-Ordners, nur über die Anmeldung abrufbar, immer als Download (Bilder nur als Bild), `nosniff` und `sandbox`-CSP. Max. 25 MB |
| Browser | Strenge CSP (nur eigene Skripte, keine externen Schriften oder Dienste), `X-Frame-Options: DENY`, kein Referrer |
| Netz | Im Container lauscht Node auf Port 3000, erreichbar nur für deinen Proxy (`ALLOW_FROM`), PostgreSQL nur lokal mit Passwort, HTTPS macht der Proxy |
| Dienst | Eigener Systembenutzer ohne Shell, systemd-Härtung (nur der Upload-Ordner ist beschreibbar) |
| Sicherung | In der App unter **Sicherung**: ZIP mit allen Daten und Anhängen herunterladen, wieder einspielen (Passwort-Abfrage, automatische Sicherheitskopie davor). Dazu täglich automatisch auf dem Server (Standard 14 Stück, einstellbar von 1 bis 90) und zusätzlich per Cron ein Datenbank-Dump nach `/var/backups/theotask`. Zugänge und Passwörter sind nicht in der Sicherung |

Nicht eingebaut, bewusst: Selbstregistrierung, „Passwort vergessen“-Mail (Zurücksetzen nur auf dem Server),
Rollen und Rechte (alle Zugänge sehen alles), Verschlüsselung ruhender Daten (dafür Proxmox/ZFS-Verschlüsselung nutzen).

## Lokal starten (Entwicklung)

```bash
scripts/dev-db.sh start                          # PostgreSQL lokal, nur 127.0.0.1
cd backend  && npm install
cd ../frontend && npm install && npm run build   # oder: npm run dev (Port 5173, Proxy auf 3000)
cd ../backend
THEOTASK_PASSWORD='ein-langes-passwort' node src/cli.ts create-user dein-name
COOKIE_SECURE=0 npm start                        # http://127.0.0.1:3000
```

`COOKIE_SECURE=0` nur lokal ohne HTTPS. Auf dem Server immer `1` (Standard).

**Zeitzone:** Standard ist `Europe/Berlin` (Server und Datenbank-Sitzung), damit "heute" und "erledigt am" überall dasselbe Datum zeigen, auch wenn der Server oder Container auf UTC läuft. Änderbar mit der Umgebungsvariable `TZ` (z. B. `TZ=Europe/Vienna`).

**Auf dem Mac dauerhaft laufen lassen** (startet beim Anmelden, startet sich bei Fehlern neu):

```bash
scripts/mac-service.sh install     # einrichten und starten, auch zum Aktualisieren
scripts/mac-service.sh status      # läuft es?   (weiter: restart | stop | log)
```

## Windows-App (eigene Installation für einen Windows-Rechner)

Ordner `desktop/`: ein kleiner Installer (`Cockpit-Setup-<Version>.exe`, rund 35 MB), der Cockpit samt eigener Datenbank auf einem Windows-10/11-Rechner einrichtet. Ohne Administratorrechte, nur für den angemeldeten Benutzer.
Aufbau: Ein Launcher (`Cockpit.exe`, das ist Node ohne Konsolenfenster) startet PostgreSQL 16 und den Cockpit-Server (eine gebündelte Datei) im Hintergrund, beides nur auf `127.0.0.1`. Die Oberfläche öffnet sich in einem eigenen Fenster von Microsoft Edge (App-Modus, ohne Adressleiste; Chrome geht auch). Wird das Fenster geschlossen, werden Server und Datenbank sauber beendet. Cockpit startet leer, der Zugang wird beim ersten Start angelegt. Daten: `%APPDATA%\Cockpit`.
Bauen: auf GitHub unter **Actions → Windows-Installer → Run workflow**, danach liegt die `.exe` direkt unter **Releases** (rechts auf der Startseite des Repos). Lokal (Linux/macOS mit `makensis`, `unzip`, `xz`): `cd desktop && npm ci && npm run dist`.
Der Installer ist nicht signiert (Windows zeigt „Unbekannter Herausgeber“: Weitere Informationen → Trotzdem ausführen). Tests der Start-Abfolge unter Linux (Datenbank, gebündelter Server, Launcher mit Schein-Browser): `cd desktop && npm test` (braucht PostgreSQL).

## Installation im Proxmox-LXC

Komplette Anleitung mit Proxy-Beispielen (nginx, Caddy, Nginx Proxy Manager, Traefik), Update, Sicherung und Fehlersuche:
**[deploy/PROXMOX.md](deploy/PROXMOX.md)**. Kurzfassung (ein Befehl auf der Proxmox-Shell, installiert und aktualisiert):

```bash
PROXY_IP=<Proxy-IP> PUBLIC_HOST=<deine.adresse> bash -c "$(curl -fsSL https://raw.githubusercontent.com/PauseSolutions/theotask/main/deploy/proxmox.sh)"
```

Von Hand:

1. Projekt auf den Proxmox-Host kopieren, dort `PROXY_IP=<Proxy-IP> PUBLIC_HOST=<deine.adresse> ./deploy/proxmox-create-lxc.sh`
2. Im Container (`pct enter <Nummer>`) `theotask-user create-user dein-name`
3. Im Reverse-Proxy `http://<Container-IP>:3000` als Ziel eintragen, Browser über die HTTPS-Adresse öffnen
4. Update: `CTID=<Nummer> ./deploy/proxmox-update-lxc.sh`

Empfohlen zusätzlich: den Container nie direkt ins Internet stellen und die Sicherung regelmäßig außerhalb ablegen
(Proxmox-Backup oder ZIP-Sicherung aus der App).

## Aufbau

Alles ist TypeScript (strenger Modus). Der Server läuft direkt mit Node (ab 22.18, ohne Build-Schritt, nur `src/…ts`), die Oberfläche baut Vite. Gemeinsame Typen für beides liegen in `shared/types.ts`. Prüfen: `npm run typecheck` (Typen) und `npm run lint` im Hauptordner, alles zusammen `scripts/check.sh`.

```
backend/
  src/index.ts        Einstiegspunkt: baut den Server aus den Teilen zusammen (56 Zeilen)
  src/config.js       Einstellungen aus der Umgebung (PORT, HOST, UPLOAD_DIR, BACKUP_DIR ...)
  src/middleware.js   Schutz: erlaubte Adressen, Sicherheits-Header, CSRF-Prüfung, Prüfung der Ids
  src/auth.js         Passwörter, Sitzungen, Sperre bei Fehlversuchen
  src/routes/         die Schnittstellen, je Thema eine Datei:
                      auth, bootstrap, people, projects, rubrics, cards (mit Kommentaren), attachments,
                      settings, subtasks, export (Excel), backup
  src/cardsLib.js     gemeinsame Abfragen für Karten (CARD_SELECT, Verknüpfungen, Verlauf)
  src/validate.js     Prüfung aller Eingaben (Kartenarten, Felder, Datum, Termine)
  src/backup.js       Sicherung als ZIP: Erzeugen, Einspielen, automatische Tagessicherung
  src/xlsx.ts, zip.ts Excel-Datei und ZIP ohne große Pakete (nur yazl)
  src/schema.sql      Datenbank (wird beim Start angepasst, ohne Daten zu verlieren)
  test/               Tests mit echtem Server und Wegwerf-Datenbank
  layout/             Browser-Tests (Playwright): alle Seiten in sechs Breiten, Bedienabläufe
frontend/
  src/App.tsx         Grundgerüst: Anmeldung, Daten laden, Fenster, Tastenkürzel
  src/nav.ts          Seiten, Überschriften, Menüzahlen, was „Neu erfassen“ anlegt
  src/shell/          Seitenmenü, obere und untere Leiste, Seitenkopf, Meldungen
  src/views/          die Seiten (Heute, Aufgaben, Projekte, Kalender, Infos ...); große Seiten haben
                      einen Unterordner mit ihren Teilen (today/, infos/, projects/)
  src/card/           Teile des Karten-Fensters (Anhänge, Kommentare, Verlauf)
  src/styles/         Gestaltung, nach Bereichen getrennt (base, controls, layout, entries, ...)
  test/               Tests der reinen Logik (Datum, Kalender)
deploy/    systemd, Installer für den LXC-Container, Proxmox-Skripte, Anleitung (PROXMOX.md)
scripts/   check.sh (alle Prüfungen), deploy-mac.sh, lokale Entwicklungs-Datenbank
```

Alle Kartenarten (Aufgabe, Bekanntmachung, Agendapunkt, Artikel, Info, Termin) liegen in einer Tabelle `cards`,
verknüpft mit Personen (`card_people`), Anhängen, Kommentaren und automatischem Verlauf. Projekte haben optional
Beginn und Ende und können Aufgaben, Notizen (Infos), Artikel und Termine bündeln.

## Lizenz

Alle Rechte vorbehalten, siehe [LICENSE](LICENSE). Der Code ist nur einsehbar, niemand darf ihn nutzen, kopieren oder ändern.

## Tests

Vor jedem Deploy muss `scripts/check.sh` grün sein (Code-Prüfung mit ESLint, Backend- und Frontend-Tests, Build, Browser-Test). Die Frontend-Tests (Vitest) prüfen Logik, Komponenten und die ganze Oberfläche; `npm run test:coverage` im Ordner `frontend` zeigt die Abdeckung. Die Backend-Tests starten einen echten Server mit einer Wegwerf-Datenbank und prüfen unter anderem Anmeldung, Sperre, CSRF-Schutz, Aufgaben, Schritte, Anhänge und die Sicherung. Voraussetzung ist ein erreichbarer PostgreSQL-Server, in dem der Datenbank-Benutzer Datenbanken anlegen darf. Auf dem Mac deployt man mit `scripts/deploy-mac.sh <Commit-Hash>`. Die Regeln stehen in `CLAUDE.md`.
