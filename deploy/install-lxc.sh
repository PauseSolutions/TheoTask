#!/usr/bin/env bash
# Installiert TheoTask in einem Debian-12/Ubuntu-24.04-Container (LXC): Node + PostgreSQL, die App lauscht auf Port 3000.
# TLS und die Adresse im Internet macht dein eigener Reverse-Proxy (siehe deploy/PROXMOX.md).
# Als root im Container ausführen, aus dem Projektordner:   ./deploy/install-lxc.sh
# Optionen als Umgebungsvariablen:
#   PROXY_IP=192.168.1.5     IP deines Proxys: nur sie erreicht den Port, ihrem X-Forwarded-For wird vertraut
#   PUBLIC_HOST=cockpit.example.org   Adresse im Browser (für den Schutz vor fremden Anfragen)
#   COOKIE_SECURE=0          nur wenn du OHNE HTTPS testest (Standard 1: Anmeldung nur über HTTPS)
#   PORT=3000
# Erneut ausführen = Update (Datenbank, Dateien und Zugänge bleiben erhalten, /etc/theotask.env wird nicht überschrieben).
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Bitte als root ausführen."; exit 1; }
SRC="$(cd "$(dirname "$0")/.." && pwd)"
APP=/opt/theotask
DATA=/var/lib/theotask
ENVF=/etc/theotask.env
export DEBIAN_FRONTEND=noninteractive

echo "==> Pakete"
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg openssl rsync postgresql unattended-upgrades >/dev/null
# Der Server läuft als TypeScript direkt in Node: dafür braucht es mindestens 22.18
if ! command -v node >/dev/null || ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)'; then
  echo "==> Node.js 22 (offizielles NodeSource-Repository)"
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
  apt-get update -qq && apt-get install -y -qq nodejs >/dev/null
fi

echo "==> Benutzer und Ordner"
id theotask >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin theotask
install -d -m 0700 -o theotask -g theotask "$DATA" "$DATA/uploads"
install -d -m 0755 "$APP"

echo "==> Datenbank (nur localhost)"
systemctl enable --now postgresql >/dev/null
if [ ! -f "$ENVF" ]; then
  DBPASS="$(openssl rand -hex 24)"
  runuser -u postgres -- psql -v ON_ERROR_STOP=1 -qc "CREATE ROLE theotask LOGIN PASSWORD '$DBPASS'"
  runuser -u postgres -- createdb -O theotask theotask
  ( umask 077
  cat > "$ENVF" <<EOF
NODE_ENV=production
PORT=${PORT:-3000}
HOST=0.0.0.0
COOKIE_SECURE=${COOKIE_SECURE:-1}
TRUST_PROXY=${PROXY_IP:-}
ALLOW_FROM=${PROXY_IP:-}
PUBLIC_HOST=${PUBLIC_HOST:-}
UPLOAD_DIR=$DATA/uploads
DATABASE_URL=postgres://theotask:$DBPASS@127.0.0.1:5432/theotask
EOF
  )
  chown root:theotask "$ENVF"; chmod 0640 "$ENVF"
fi
# Sicherungsordner (auch bei Updates älterer Installationen)
grep -q '^BACKUP_DIR=' "$ENVF" || echo "BACKUP_DIR=$DATA/backups" >> "$ENVF"
install -d -m 0700 -o theotask -g theotask "$DATA/backups"

echo "==> Programm kopieren und bauen"
rsync -a --delete --exclude node_modules --exclude dist --exclude .git --exclude .pgdata --exclude uploads "$SRC/backend" "$SRC/frontend" "$SRC/shared" "$SRC/tsconfig.base.json" "$APP/"
( cd "$APP/backend" && npm ci --omit=dev --no-audit --no-fund --silent )
( cd "$APP/frontend" && npm ci --no-audit --no-fund --silent && npm run build --silent )
chown -R root:root "$APP"; chmod -R go-w,go+rX "$APP"   # der Dienst läuft als Benutzer theotask und muss lesen dürfen

echo "==> Dienst"
install -m 0644 "$SRC/deploy/theotask.service" /etc/systemd/system/theotask.service
systemctl daemon-reload
systemctl enable theotask >/dev/null
systemctl restart theotask

echo "==> Hilfsprogramme (Zugänge, Backup)"
cat > /usr/local/bin/theotask-user <<'EOF'
#!/usr/bin/env bash
# Zugänge verwalten: theotask-user create-user <name> | reset-password <name> | delete-user <name> | list-users
set -a; . /etc/theotask.env; set +a
cd /opt/theotask/backend
exec runuser -u theotask --preserve-environment -- node src/cli.ts "$@"
EOF
cat > /usr/local/bin/theotask-backup <<'EOF'
#!/usr/bin/env bash
# Tägliche Sicherung: Datenbank und Anhänge nach /var/backups/theotask, 14 Tage behalten.
set -euo pipefail
umask 077
D=/var/backups/theotask; mkdir -p "$D"
TS=$(date +%F_%H%M)
runuser -u postgres -- pg_dump -Fc theotask > "$D/db_$TS.dump"
tar -C /var/lib/theotask -czf "$D/uploads_$TS.tar.gz" uploads
find "$D" -type f -mtime +14 -delete
EOF
chmod 0750 /usr/local/bin/theotask-user /usr/local/bin/theotask-backup
ln -sf /usr/local/bin/theotask-backup /etc/cron.daily/theotask-backup
# auch in /usr/bin, denn "pct enter" hat /usr/local/bin nicht immer im Suchpfad
ln -sf /usr/local/bin/theotask-user /usr/bin/theotask-user
ln -sf /usr/local/bin/theotask-backup /usr/bin/theotask-backup

echo
IP="$(hostname -I | awk '{print $1}')"
echo "Fertig. TheoTask läuft im Container auf http://$IP:${PORT:-3000}/"
echo "Trage diese Adresse als Ziel (Upstream) in deinen Reverse-Proxy ein, Beispiele: deploy/PROXMOX.md"
[ -n "${PROXY_IP:-}" ] || echo "Tipp: mit PROXY_IP=<IP deines Proxys> ./deploy/install-lxc.sh erreicht nur der Proxy den Port."
if [ "$(runuser -u postgres -- psql -tAd theotask -c 'SELECT count(*) FROM users' 2>/dev/null || echo 0)" = "0" ]; then
  echo "Noch kein Zugang vorhanden. Lege deinen jetzt an (im Container):"
  echo "    /usr/local/bin/theotask-user create-user dein-name"
fi
