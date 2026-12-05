#!/usr/bin/env bash
# Installiert TheoTask in einem Debian-12/Ubuntu-24.04-Container (LXC): nginx + Node + PostgreSQL.
# Als root im Container ausführen, aus dem geklonten Repository:   ./deploy/install-lxc.sh
# Erneut ausführen = Update (Datenbank, Dateien und Zugänge bleiben erhalten).
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Bitte als root ausführen."; exit 1; }
SRC="$(cd "$(dirname "$0")/.." && pwd)"
APP=/opt/theotask
DATA=/var/lib/theotask
ENVF=/etc/theotask.env
export DEBIAN_FRONTEND=noninteractive

echo "==> Pakete"
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg openssl rsync nginx postgresql unattended-upgrades >/dev/null
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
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
  umask 077
  cat > "$ENVF" <<EOF
NODE_ENV=production
PORT=3000
HOST=127.0.0.1
COOKIE_SECURE=1
UPLOAD_DIR=$DATA/uploads
DATABASE_URL=postgres://theotask:$DBPASS@127.0.0.1:5432/theotask
EOF
  chown root:theotask "$ENVF"; chmod 0640 "$ENVF"
fi
# Sicherungsordner (auch bei Updates älterer Installationen)
grep -q '^BACKUP_DIR=' "$ENVF" || echo "BACKUP_DIR=$DATA/backups" >> "$ENVF"
install -d -m 0700 -o theotask -g theotask "$DATA/backups"

echo "==> Programm kopieren und bauen"
rsync -a --delete --exclude node_modules --exclude dist --exclude .git --exclude .pgdata --exclude uploads "$SRC/backend" "$SRC/frontend" "$APP/"
( cd "$APP/backend" && npm ci --omit=dev --no-audit --no-fund --silent )
( cd "$APP/frontend" && npm ci --no-audit --no-fund --silent && npm run build --silent )
chown -R root:root "$APP"; chmod -R go-w "$APP"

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
exec runuser -u theotask --preserve-environment -- node src/cli.js "$@"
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

echo "==> nginx mit HTTPS"
install -d -m 0750 /etc/nginx/tls
if [ ! -f /etc/nginx/tls/theotask.crt ]; then
  HOSTN="$(hostname)"; IPS="$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9.]+$' | sed 's/^/IP:/' | paste -sd, -)"
  SAN="DNS:$HOSTN,DNS:localhost${IPS:+,$IPS}"
  openssl req -x509 -newkey rsa:3072 -sha256 -days 3650 -nodes -subj "/CN=$HOSTN" -addext "subjectAltName=$SAN" \
    -keyout /etc/nginx/tls/theotask.key -out /etc/nginx/tls/theotask.crt 2>/dev/null
  chmod 0600 /etc/nginx/tls/theotask.key
fi
rm -f /etc/nginx/sites-enabled/default
install -m 0644 "$SRC/deploy/nginx.conf" /etc/nginx/conf.d/theotask.conf
nginx -t
systemctl enable --now nginx >/dev/null
systemctl reload nginx

echo
echo "Fertig. TheoTask läuft auf https://$(hostname -I | awk '{print $1}')/"
if [ "$(runuser -u postgres -- psql -tAd theotask -c 'SELECT count(*) FROM users' 2>/dev/null || echo 0)" = "0" ]; then
  echo "Noch kein Zugang vorhanden. Lege deinen jetzt an:"
  echo "    theotask-user create-user dein-name"
fi
