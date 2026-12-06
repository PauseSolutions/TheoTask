#!/usr/bin/env bash
# Update eines bestehenden Containers. Auf dem PROXMOX-HOST, im aktuellen Projektordner:
#   CTID=210 ./deploy/proxmox-update-lxc.sh
# Daten, Anhänge, Zugänge und /etc/theotask.env im Container bleiben erhalten.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Bitte als root auf dem Proxmox-Host ausführen."; exit 1; }
: "${CTID:?Bitte CTID=<Container-Nummer> angeben}"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
TGZ="$(mktemp /tmp/theotask-src.XXXXXX.tgz)"
tar czf "$TGZ" -C "$SRC" --exclude=node_modules --exclude=.git --exclude=dist --exclude=uploads --exclude=.pgdata --exclude=backups .
pct push "$CTID" "$TGZ" /root/theotask-src.tgz
rm -f "$TGZ"
pct exec "$CTID" -- bash -c 'rm -rf /root/theotask && mkdir -p /root/theotask && tar xzf /root/theotask-src.tgz -C /root/theotask && cd /root/theotask && ./deploy/install-lxc.sh'
echo "Update fertig."
