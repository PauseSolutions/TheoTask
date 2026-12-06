#!/usr/bin/env bash
# TheoTask auf Proxmox installieren ODER aktualisieren, mit einem Befehl auf der PROXMOX-SHELL (Host, als root).
# Das Repository muss nur für diesen Moment öffentlich sein (der Quellcode wird als Archiv von GitHub geladen).
#
#   Neu installieren:
#     PROXY_IP=192.168.1.5 PUBLIC_HOST=cockpit.example.org bash -c "$(curl -fsSL https://raw.githubusercontent.com/PauseSolutions/theotask/main/deploy/proxmox.sh)"
#   Aktualisieren (findet den Container "theotask" selbst, sonst CTID=210 angeben):
#     bash -c "$(curl -fsSL https://raw.githubusercontent.com/PauseSolutions/theotask/main/deploy/proxmox.sh)"
#
# Das Skript erkennt selbst, ob es schon einen Container namens "theotask" gibt (dann Update, sonst Neuinstallation).
# Erzwingen: MODE=install oder MODE=update. Weitere Einstellungen (CTID, STORAGE, BRIDGE, IPCFG, VLAN, DISK_GB, MEM_MB,
# PORT, COOKIE_SECURE) wie in deploy/proxmox-create-lxc.sh. BRANCH=main ist der Vorgabe-Zweig.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Bitte als root auf dem Proxmox-Host ausführen."; exit 1; }
command -v pct >/dev/null || { echo "Das gehört auf die Proxmox-Shell (pct nicht gefunden)."; exit 1; }
command -v curl >/dev/null || { echo "curl fehlt (apt-get install -y curl)."; exit 1; }

REPO="${REPO:-PauseSolutions/theotask}"
BRANCH="${BRANCH:-main}"
HOSTNAME_CT="${HOSTNAME_CT:-theotask}"
WORK="$(mktemp -d /tmp/theotask-dl.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT

echo "==> Lade $REPO ($BRANCH) von GitHub"
TARBALL_URL="${TARBALL_URL:-https://github.com/$REPO/archive/refs/heads/$BRANCH.tar.gz}"
if ! curl -fsSL "$TARBALL_URL" | tar xz -C "$WORK" 2>/dev/null; then
  echo "Download fehlgeschlagen. Ist das Repository gerade öffentlich und der Zweig '$BRANCH' vorhanden?"
  exit 1
fi
SRC="$(find "$WORK" -mindepth 1 -maxdepth 1 -type d | head -1)"
[ -f "$SRC/deploy/proxmox-create-lxc.sh" ] || { echo "Archiv sieht unvollständig aus."; exit 1; }

# vorhandenen Container finden
if [ -z "${CTID:-}" ]; then
  CTID="$(pct list | awk -v h="$HOSTNAME_CT" 'NR>1 && $NF==h {print $1; exit}')"
fi
MODE="${MODE:-$([ -n "${CTID:-}" ] && echo update || echo install)}"

# Rückfragen nur beim Neuinstallieren und nur an einem Terminal
if [ "$MODE" = install ] && [ -t 0 ]; then
  [ -n "${PROXY_IP:-}" ] || read -r -p "IP deines Reverse-Proxys (leer = jeder im Netz darf den Port erreichen): " PROXY_IP || true
  [ -n "${PUBLIC_HOST:-}" ] || read -r -p "Adresse im Browser, z. B. cockpit.example.org (leer = später in /etc/theotask.env): " PUBLIC_HOST || true
fi
export PROXY_IP="${PROXY_IP:-}" PUBLIC_HOST="${PUBLIC_HOST:-}"

if [ "$MODE" = update ]; then
  [ -n "${CTID:-}" ] || { echo "Kein Container '$HOSTNAME_CT' gefunden. CTID=<Nummer> angeben."; exit 1; }
  echo "==> Update von Container $CTID"
  CTID="$CTID" bash "$SRC/deploy/proxmox-update-lxc.sh"
else
  echo "==> Neuinstallation"
  bash "$SRC/deploy/proxmox-create-lxc.sh"
fi
echo
echo "Fertig. Das Repository kannst du jetzt wieder privat stellen."
