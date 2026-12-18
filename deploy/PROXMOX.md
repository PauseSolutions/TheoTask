# TheoTask auf Proxmox (LXC-Container)

Ein kleiner Debian-12-Container (1 GB RAM, 8 GB Platte) mit Node, PostgreSQL und der App. Die App lauscht auf **Port 3000**.
HTTPS und die Adresse im Internet macht dein eigener Reverse-Proxy.

## Schnellweg: ein Befehl auf der Proxmox-Shell

Das Repository kurz auf GitHub öffentlich stellen, dann auf der **Proxmox-Shell** (Host, als root):

**Installieren, erstmal nur im lokalen Netz** (Aufruf über `http://<Container-IP>:3000`, jeder im Netz kommt an den Port):

```bash
COOKIE_SECURE=0 bash -c "$(curl -fsSL https://raw.githubusercontent.com/PauseSolutions/theotask/main/deploy/proxmox.sh)"
```

Sobald dein Reverse-Proxy mit HTTPS davor sitzt, im Container in `/etc/theotask.env` `COOKIE_SECURE=1` und `TRUST_PROXY=<Proxy-IP>`
setzen (nur dann stimmt die erkannte IP für die Anmelde-Sperre) und `systemctl restart theotask`. `PROXY_IP` und `PUBLIC_HOST`
sind optional und nur für einen abgeschotteten Betrieb nötig.

**Aktualisieren** (findet den Container „theotask“ selbst):

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/PauseSolutions/theotask/main/deploy/proxmox.sh)"
```

Danach das Repository wieder privat stellen. Das Skript erkennt selbst, ob es schon einen Container „theotask“ gibt. Bei mehreren
Containern oder anderem Namen `CTID=210` davorsetzen, andere Zweige mit `BRANCH=name`. Daten, Anhänge, Zugänge und
`/etc/theotask.env` bleiben beim Update erhalten. Das Skript lädt den Code als Archiv und installiert ihn im Container.
Der Container selbst braucht keinen Zugriff auf GitHub.

Wer das Repository nicht öffentlich stellen will, nimmt den Weg von Hand:

## 1. Projekt auf den Proxmox-Host kopieren

Vom Mac aus (Ordner anpassen, `PROXMOX` ist die Adresse deines Hosts):

```bash
rsync -a --exclude node_modules --exclude .git --exclude dist ~/Desktop/theoctask/ root@PROXMOX:/root/theotask/
```

## 2. Container anlegen und installieren

Auf dem Proxmox-Host, eine Zeile (Werte anpassen):

```bash
cd /root/theotask && PROXY_IP=192.168.1.5 PUBLIC_HOST=cockpit.example.org ./deploy/proxmox-create-lxc.sh
```

- `PROXY_IP`: die IP deines Reverse-Proxys. Dann erreicht **nur dieser** den Port 3000 und seinen `X-Forwarded-For`-Angaben wird vertraut.
- `PUBLIC_HOST`: die Adresse, unter der du die App im Browser öffnest.
- Weitere Einstellungen (Container-Nummer, Speicher, feste IP, VLAN) stehen im Kopf von `deploy/proxmox-create-lxc.sh`, zum Beispiel `IPCFG=192.168.1.50/24,gw=192.168.1.1`.

Am Ende nennt das Skript die IP des Containers.

## 3. Zugang anlegen

Es gibt bewusst keinen Standard-Zugang. Im Container:

```bash
pct enter 210
/usr/local/bin/theotask-user create-user dein-name
```

(`210` durch die Nummer deines Containers ersetzen.) Das Passwort mindestens 12 Zeichen, am besten ein langer Satz.

## 4. Reverse-Proxy auf Port 3000 zeigen lassen

Ziel ist `http://<Container-IP>:3000`. Wichtig sind drei Dinge: **WebSockets sind nicht nötig**, der `Host`-Kopf soll
durchgereicht werden, und Uploads müssen groß genug sein (Anhänge 25 MB, Sicherung einspielen bis 2 GB).

**nginx**

```nginx
server {
    listen 443 ssl http2;
    server_name cockpit.example.org;
    # ssl_certificate ... (dein Zertifikat)

    client_max_body_size 2g;

    location / {
        proxy_pass http://192.168.1.50:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_request_buffering off;
        proxy_read_timeout 300s;
    }
}
```

**Caddy**

```
cockpit.example.org {
    request_body { max_size 2GB }
    reverse_proxy 192.168.1.50:3000
}
```

**Nginx Proxy Manager**: neuer Proxy-Host, Domain `cockpit.example.org`, Ziel `http`, `192.168.1.50`, Port `3000`, SSL-Zertifikat
anfordern, „Force SSL“ an. Unter „Advanced“ eintragen: `client_max_body_size 2g;`

**Traefik**: Dienst mit URL `http://192.168.1.50:3000`, Router mit TLS. Die Standardwerte reichen, für große Sicherungen die
Grenze beim Request-Body anheben.

## 5. Prüfen

1. `https://cockpit.example.org` öffnen, mit dem angelegten Zugang anmelden.
2. In der App unter **Einstellungen** steht, wie du sie als App auf Mac und iPhone installierst (Teilen-Menü in Safari).
   Das geht über deine HTTPS-Adresse, dort funktionieren auch Zwischenspeicher und Installation vollständig.
3. Unter **Sicherung** einmal eine Sicherung herunterladen und außerhalb des Containers ablegen.

## Daten vom Mac übernehmen

Auf dem Mac in der App unter **Sicherung** „Sicherung herunterladen (ZIP)“, in der neuen App unter **Sicherung**
„Wiederherstellen (Import)“. Karten, Personen, Anhänge und Einstellungen kommen mit, Zugänge nicht (die legst du mit
`theotask-user` an).

## Betrieb

| Was | Befehl (im Container, `pct enter 210`) |
| --- | --- |
| Läuft es? | `systemctl status theotask` |
| Protokoll | `journalctl -u theotask -e` |
| Neuer Zugang | `theotask-user create-user name` |
| Passwort vergessen | `theotask-user reset-password name` |
| Einstellungen ändern | `nano /etc/theotask.env`, dann `systemctl restart theotask` |
| Sicherung von Hand | `theotask-backup` (Datenbank und Anhänge nach `/var/backups/theotask`) |

Sicherungen: Die App legt täglich eine ZIP-Sicherung unter `/var/lib/theotask/backups` an (Standard: die letzten 14, in der App unter Sicherung einstellbar), dazu läuft täglich
`theotask-backup`. Beides liegt im selben Container. Zusätzlich sollte der Container in Proxmox gesichert werden
(Rechenzentrum, Sicherung, Zeitplan), oder die ZIP-Sicherung wird regelmäßig heruntergeladen.

**Update:** neuen Projektstand wie in Schritt 1 auf den Host kopieren, dann dort

```bash
CTID=210 ./deploy/proxmox-update-lxc.sh
```

Daten, Zugänge und `/etc/theotask.env` bleiben erhalten.

## Einstellungen in `/etc/theotask.env`

| Name | Bedeutung |
| --- | --- |
| `PORT` | Port der App, Standard 3000 |
| `HOST` | `0.0.0.0` im Container |
| `TRUST_PROXY` | IP deines Proxys, nur von ihr werden `X-Forwarded-*`-Angaben geglaubt |
| `ALLOW_FROM` | Komma-getrennte IPs oder Netze (z. B. `192.168.1.0/24`), die den Port erreichen dürfen. Leer = alle |
| `PUBLIC_HOST` | Adresse im Browser, wird bei Schreibzugriffen als erlaubter Absender akzeptiert |
| `COOKIE_SECURE` | `1` = Anmeldung nur über HTTPS (Standard). `0` nur zum Testen ohne HTTPS |

## Wenn etwas nicht klappt

- **Anmelden geht nicht, es passiert nichts:** Du rufst die App ohne HTTPS auf, aber `COOKIE_SECURE=1`. Über die HTTPS-Adresse
  des Proxys öffnen, oder nur zum Testen `COOKIE_SECURE=0` setzen und neu starten.
- **„Anfrage abgelehnt“ beim Speichern:** Der Proxy reicht den `Host`-Kopf nicht durch. `proxy_set_header Host $host;` setzen
  oder `PUBLIC_HOST` und `TRUST_PROXY` in `/etc/theotask.env` eintragen.
- **Seite nicht erreichbar:** Mit `curl http://<Container-IP>:3000/` im Proxmox-Host prüfen. Steht `ALLOW_FROM` auf der
  falschen IP, wird die Verbindung sofort getrennt.
- **Große Sicherung wird abgelehnt:** `client_max_body_size` (nginx) bzw. die Grenze im Proxy erhöhen.
