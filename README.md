# TheoTask · Ältesten-Cockpit

Selbst gehostete Web-App für die Aufgaben der Ältestenschaft: Aufgaben mit Wiedervorlage, Bekanntmachungen mit
E-Mail-Text aus Vorlage, Agenda für die Ältestenbesprechung, Artikel mit Tags, Infos und Dokumente, Projekte,
Personen, Archiv und Excel-Export. Die Oberfläche folgt dem UX-Design-Prototyp.

**Stack:** React (Vite) · Node.js/Express · PostgreSQL · nginx (im LXC-Container auf Proxmox)

## Sicherheit (kurz)

| Thema | Umsetzung |
|---|---|
| Start | Alles leer: keine Personen, Projekte, Tags, Karten und **kein Standard-Zugang** |
| Zugänge | Nur per Server-Befehl `theotask-user create-user <name>`, nicht über die Webseite. Passwort mind. 12 Zeichen |
| Passwörter | scrypt (N=32768) mit eigenem Salt, nie im Klartext, Prüfung in konstanter Zeit |
| Sitzungen | Zufälliges 256-Bit-Token im Cookie (`HttpOnly`, `SameSite=Strict`, `Secure`); in der Datenbank nur der SHA-256-Hash. 14 Tage gleitend, Abmelden löscht sie serverseitig |
| Durchprobieren | Sperre nach 5 Fehlversuchen (pro IP und Name, wächst bis 1 h) plus nginx-Limit 5/Min. |
| Zugriff | **Jede** Route außer Anmeldung verlangt eine gültige Sitzung, auch Dateien und Excel-Export |
| CSRF | `SameSite=Strict`, Pflicht-Header bei Schreibzugriffen und Origin-Prüfung |
| Eingaben | Alle Felder werden einzeln geprüft (Typ, Länge, erlaubte Werte), SQL nur mit Parametern |
| Anhänge | Zufällige Dateinamen außerhalb des Web-Ordners, nur über die Anmeldung abrufbar, immer als Download (Bilder nur als Bild), `nosniff` und `sandbox`-CSP. Max. 25 MB |
| Browser | Strenge CSP (nur eigene Skripte, keine externen Schriften oder Dienste), `X-Frame-Options: DENY`, kein Referrer |
| Netz | Node lauscht nur auf `127.0.0.1`, PostgreSQL nur lokal mit Passwort, nach außen nur nginx mit HTTPS (HSTS) |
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

**Auf dem Mac dauerhaft laufen lassen** (startet beim Anmelden, startet sich bei Fehlern neu):

```bash
scripts/mac-service.sh install     # einrichten und starten, auch zum Aktualisieren
scripts/mac-service.sh status      # läuft es?   (weiter: restart | stop | log)
```

## Installation im Proxmox-LXC

1. **Auf dem Proxmox-Host** den Container anlegen (Werte oben im Skript oder als Umgebungsvariablen anpassen):
   ```bash
   CTID=210 STORAGE=local-lvm ./deploy/proxmox-create-lxc.sh
   ```
   Oder von Hand: unprivilegierter Debian-12-Container, 1 GB RAM, 16 GB Disk, `onboot=1`.
2. **Im Container:**
   ```bash
   apt-get update && apt-get install -y git
   git clone https://github.com/PauseSolutions/TheoTask.git && cd TheoTask
   ./deploy/install-lxc.sh
   theotask-user create-user dein-name
   ```
3. `https://<Container-IP>/` öffnen. Das Zertifikat ist selbst signiert, der Browser warnt einmalig. Besser: ein
   internes Zertifikat oder Reverse-Proxy mit Let's-Encrypt davor, dann `/etc/nginx/tls/theotask.{crt,key}` ersetzen.
4. **Update:** `git pull && ./deploy/install-lxc.sh` (Daten bleiben erhalten).

Empfohlen zusätzlich: Proxmox-Firewall nur für dein Heimnetz freigeben, den Container nie ins Internet stellen,
und die Sicherung aus `/var/backups/theotask` regelmäßig außerhalb des Containers ablegen (z. B. Proxmox-Backup).

### Zugänge verwalten

```bash
theotask-user create-user <name>      # neuer Zugang
theotask-user reset-password <name>   # setzt Passwort, beendet alle Sitzungen
theotask-user delete-user <name>
theotask-user list-users
```

### Sicherung in der App

Unter **Sicherung** lädst du alles als eine ZIP-Datei herunter (Karten, Personen, Projekte, Tags, Kommentare,
Verlauf, E-Mail-Vorlage, alle Anhänge) und kannst sie später auf demselben oder einem neuen Rechner einspielen.
Der Import **ersetzt alle Daten**, fragt dein Passwort ab und legt vorher selbst eine Sicherheitskopie an.
Lege die heruntergeladene Datei außerhalb des Servers ab, die automatischen Sicherungen liegen auf demselben Rechner.
Die Sicherung enthält keine Zugänge: nach einem Umzug legst du sie mit `theotask-user create-user` neu an.

### Wiederherstellen auf Server-Ebene (ohne App)

```bash
runuser -u postgres -- pg_restore -c -d theotask /var/backups/theotask/db_<datum>.dump
tar -C /var/lib/theotask -xzf /var/backups/theotask/uploads_<datum>.tar.gz
```

## Aufbau

```
backend/   Express-API, Anmeldung, Excel-Export, CLI für Zugänge (src/schema.sql = Datenbank)
frontend/  React-Oberfläche (Vite)
deploy/    nginx, systemd, Installer für den LXC-Container, Proxmox-Skript
scripts/   Lokale Entwicklungs-Datenbank
```

Alle Kartenarten (Aufgabe, Bekanntmachung, Agendapunkt, Artikel, Info) liegen in einer Tabelle `cards`,
verknüpft mit Personen (`card_people`), Tags, Anhängen, Kommentaren und automatischem Verlauf.
