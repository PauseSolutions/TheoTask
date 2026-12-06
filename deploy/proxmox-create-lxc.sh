#!/usr/bin/env bash
# Auf dem PROXMOX-HOST ausführen. Legt einen unprivilegierten Debian-12-Container an, kopiert TheoTask hinein
# und installiert es (Node, PostgreSQL, Dienst auf Port 3000). Danach nur noch deinen Proxy auf den Container zeigen lassen.
#
#   Projektordner auf den Proxmox-Host kopieren (z. B. vom Mac: rsync -a --exclude node_modules --exclude .git ./ root@PROXMOX:/root/theotask/),
#   dann auf dem Host:
#     cd /root/theotask && PROXY_IP=192.168.1.5 PUBLIC_HOST=cockpit.example.org ./deploy/proxmox-create-lxc.sh
#
# Einstellbar über Umgebungsvariablen (Vorgaben in Klammern):
#   CTID (nächste freie)  HOSTNAME_CT (theotask)  STORAGE (local-lvm)  TEMPLATE_STORAGE (local)  BRIDGE (vmbr0)
#   DISK_GB (8)  MEM_MB (1024)  CORES (2)  IPCFG (dhcp, oder z. B. 192.168.1.50/24,gw=192.168.1.1)  VLAN (keins)
#   PROXY_IP (leer)  PUBLIC_HOST (leer)  COOKIE_SECURE (1)  PORT (3000)
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Bitte als root auf dem Proxmox-Host ausführen."; exit 1; }
command -v pct >/dev/null || { echo "Dieses Skript gehört auf den Proxmox-Host (pct nicht gefunden)."; exit 1; }
SRC="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$SRC/backend/package.json" ] || { echo "Projektordner nicht gefunden ($SRC)."; exit 1; }

CTID="${CTID:-$(pvesh get /cluster/nextid)}"
HOSTNAME_CT="${HOSTNAME_CT:-theotask}"
STORAGE="${STORAGE:-local-lvm}"
TEMPLATE_STORAGE="${TEMPLATE_STORAGE:-local}"
BRIDGE="${BRIDGE:-vmbr0}"
DISK_GB="${DISK_GB:-8}"
MEM_MB="${MEM_MB:-1024}"
CORES="${CORES:-2}"
IPCFG="${IPCFG:-dhcp}"
VLAN="${VLAN:-}"
PORT="${PORT:-3000}"
NET="name=eth0,bridge=$BRIDGE,ip=$IPCFG,firewall=1${VLAN:+,tag=$VLAN}"

echo "==> Debian-12-Vorlage"
pveam update >/dev/null
TEMPLATE="$(pveam available --section system | awk '/debian-12-standard/ {print $2}' | sort -V | tail -1)"
[ -n "$TEMPLATE" ] || { echo "Kein Debian-12-Template gefunden."; exit 1; }
pveam list "$TEMPLATE_STORAGE" | grep -q "$TEMPLATE" || pveam download "$TEMPLATE_STORAGE" "$TEMPLATE"

echo "==> Container $CTID anlegen ($HOSTNAME_CT)"
pct create "$CTID" "$TEMPLATE_STORAGE:vztmpl/$TEMPLATE" \
  --hostname "$HOSTNAME_CT" --unprivileged 1 --features nesting=0 \
  --cores "$CORES" --memory "$MEM_MB" --swap 512 \
  --rootfs "$STORAGE:$DISK_GB" \
  --net0 "$NET" \
  --onboot 1 --start 1

echo "==> Warte auf Netzwerk im Container"
for _ in $(seq 1 60); do
  pct exec "$CTID" -- sh -c 'getent hosts deb.debian.org >/dev/null 2>&1' && break
  sleep 2
done
pct exec "$CTID" -- sh -c 'getent hosts deb.debian.org >/dev/null' || { echo "Container hat kein Internet (DNS/Gateway prüfen), Abbruch."; exit 1; }

echo "==> Programm in den Container kopieren"
TGZ="$(mktemp /tmp/theotask-src.XXXXXX.tgz)"
tar czf "$TGZ" -C "$SRC" --exclude=node_modules --exclude=.git --exclude=dist --exclude=uploads --exclude=.pgdata --exclude=backups .
pct push "$CTID" "$TGZ" /root/theotask-src.tgz
rm -f "$TGZ"

echo "==> Installation im Container (dauert einige Minuten)"
pct exec "$CTID" -- env PROXY_IP="${PROXY_IP:-}" PUBLIC_HOST="${PUBLIC_HOST:-}" COOKIE_SECURE="${COOKIE_SECURE:-1}" PORT="$PORT" \
  bash -c 'rm -rf /root/theotask && mkdir -p /root/theotask && tar xzf /root/theotask-src.tgz -C /root/theotask && cd /root/theotask && ./deploy/install-lxc.sh'

IP="$(pct exec "$CTID" -- hostname -I | awk '{print $1}')"
echo
echo "================================================================"
echo " Fertig. TheoTask läuft in Container $CTID auf http://$IP:$PORT"
echo
echo " 1) Zugang anlegen (fragt nach dem Passwort):"
echo "      pct enter $CTID"
echo "      /usr/local/bin/theotask-user create-user dein-name"
echo " 2) In deinem Reverse-Proxy als Ziel eintragen: http://$IP:$PORT"
echo "    (Beispiele in deploy/PROXMOX.md)"
echo " 3) Im Browser über deine HTTPS-Adresse öffnen, anmelden, Sicherung einrichten."
echo "================================================================"
