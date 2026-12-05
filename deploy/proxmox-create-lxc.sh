#!/usr/bin/env bash
# Auf dem PROXMOX-HOST ausführen. Legt einen unprivilegierten Debian-12-Container an, startet ihn
# und gibt die nächsten Schritte aus. Werte oben anpassen.
set -euo pipefail
CTID="${CTID:-210}"
HOSTNAME="${HOSTNAME_CT:-theotask}"
STORAGE="${STORAGE:-local-lvm}"          # Speicher für das Container-Laufwerk
TEMPLATE_STORAGE="${TEMPLATE_STORAGE:-local}"
BRIDGE="${BRIDGE:-vmbr0}"
DISK_GB="${DISK_GB:-16}"
MEM_MB="${MEM_MB:-1024}"
CORES="${CORES:-2}"
IPCFG="${IPCFG:-dhcp}"                   # oder z. B. 192.168.1.50/24,gw=192.168.1.1

pveam update >/dev/null
TEMPLATE="$(pveam available --section system | awk '/debian-12-standard/ {print $2}' | sort -V | tail -1)"
[ -n "$TEMPLATE" ] || { echo "Kein Debian-12-Template gefunden."; exit 1; }
pveam list "$TEMPLATE_STORAGE" | grep -q "$TEMPLATE" || pveam download "$TEMPLATE_STORAGE" "$TEMPLATE"

pct create "$CTID" "$TEMPLATE_STORAGE:vztmpl/$TEMPLATE" \
  --hostname "$HOSTNAME" --unprivileged 1 --features nesting=0 \
  --cores "$CORES" --memory "$MEM_MB" --swap 512 \
  --rootfs "$STORAGE:$DISK_GB" \
  --net0 "name=eth0,bridge=$BRIDGE,ip=$IPCFG,firewall=1" \
  --onboot 1 --start 1

echo "Container $CTID läuft. Weiter im Container:"
echo "  pct enter $CTID"
echo "  apt-get update && apt-get install -y git"
echo "  git clone https://github.com/PauseSolutions/TheoTask.git && cd TheoTask"
echo "  ./deploy/install-lxc.sh"
echo "  theotask-user create-user dein-name"
