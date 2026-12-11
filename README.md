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
| Sicherung | In der App unter **Sicherung**: ZIP mit allen Daten und Anhängen herunterladen, wieder einspielen (Passwort-Abfrage, automatische Sicherheitskopie davor). Dazu täglich automatisch auf dem Server (14 Stück) und zusätzlich per Cron ein Datenbank-Dump nach `/var/backups/theotask`. Zugänge und Passwörter sind nicht in der Sicherung |

Nicht eingebaut, bewusst: Selbstregistrierung, „Passwort vergessen“-Mail (Zurücksetzen nur auf dem Server),
Rollen und Rechte (alle Zugänge sehen alles), Verschlüsselung ruhender Daten (dafür Proxmox/ZFS-Verschlüsselung nutzen).

## Lokal starten (Entwicklung)

```bash
scripts/dev-db.sh start                          # PostgreSQL lokal, nur 127.0.0.1
cd backend  && npm install
cd ../frontend && npm install && npm run build   # oder: npm run dev (Port 5173, Proxy auf 3000)
cd ../backend
THEOTASK_PASSWORD='ein-langes-passwort' node src/cli.js create-user dein-name
COOKIE_SECURE=0 npm start                        # http://127.0.0.1:3000
```

`COOKIE_SECURE=0` nur lokal ohne HTTPS. Auf dem Server immer `1` (Standard).

**Zeitzone:** Standard ist `Europe/Berlin` (Server und Datenbank-Sitzung), damit "heute" und "erledigt am" überall dasselbe Datum zeigen, auch wenn der Server oder Container auf UTC läuft. Änderbar mit der Umgebungsvariable `TZ` (z. B. `TZ=Europe/Vienna`).

**Auf dem Mac dauerhaft laufen lassen** (startet beim Anmelden, startet sich bei Fehlern neu):

```bash
scripts/mac-service.sh install     # einrichten und starten, auch zum Aktualisieren
scripts/mac-service.sh status      # läuft es?   (weiter: restart | stop | log)
```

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

```
backend/   Express-API, Anmeldung, Excel-Export, CLI für Zugänge (src/schema.sql = Datenbank)
frontend/  React-Oberfläche (Vite)
deploy/    systemd, Installer für den LXC-Container, Proxmox-Skripte, Anleitung (PROXMOX.md)
scripts/   Lokale Entwicklungs-Datenbank
```

Alle Kartenarten (Aufgabe, Bekanntmachung, Agendapunkt, Artikel, Info) liegen in einer Tabelle `cards`,
verknüpft mit Personen (`card_people`), Anhängen, Kommentaren und automatischem Verlauf.

## Lizenz

Alle Rechte vorbehalten, siehe [LICENSE](LICENSE). Der Code ist nur einsehbar, niemand darf ihn nutzen, kopieren oder ändern.

## Tests

Vor jedem Deploy muss `scripts/check.sh` grün sein (Syntax, Backend- und Frontend-Tests, Build). Die Backend-Tests starten einen echten Server mit einer Wegwerf-Datenbank und prüfen unter anderem Anmeldung, Sperre, CSRF-Schutz, Aufgaben, Schritte, Anhänge und die Sicherung. Voraussetzung ist ein erreichbarer PostgreSQL-Server, in dem der Datenbank-Benutzer Datenbanken anlegen darf. Auf dem Mac deployt man mit `scripts/deploy-mac.sh <Commit-Hash>`. Die Regeln stehen in `CLAUDE.md`.
