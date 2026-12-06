#!/usr/bin/env bash
# TheoTask lokal starten (macOS oder Linux), zum Testen unter http://127.0.0.1:3000
#   ./scripts/start-local.sh
# Beim ersten Mal: prüft Node und PostgreSQL, legt die Datenbank an, baut die Oberfläche und
# fragt dich nach Benutzername und Passwort für deinen Zugang. Danach startet es den Server.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
PORT="${PORT:-3000}"
DB="${THEOTASK_DB:-theotask}"

say() { printf '\n==> %s\n' "$*"; }
need() { command -v "$1" >/dev/null 2>&1; }

# Homebrew-Pfade (Apple Silicon und Intel)
for p in /opt/homebrew/bin /usr/local/bin /opt/homebrew/opt/postgresql@16/bin /usr/local/opt/postgresql@16/bin /opt/homebrew/opt/postgresql@17/bin /opt/homebrew/opt/postgresql@15/bin; do
  [ -d "$p" ] && PATH="$p:$PATH"
done

say "Voraussetzungen prüfen"
missing=()
need node || missing+=(node)
need psql || missing+=(postgresql@16)
if [ ${#missing[@]} -gt 0 ]; then
  echo "Es fehlt: ${missing[*]}"
  if need brew; then
    read -r -p "Mit Homebrew installieren (brew install ${missing[*]})? [j/N] " a
    [ "$a" = "j" ] || { echo "Abgebrochen."; exit 1; }
    brew install "${missing[@]}"
    PATH="/opt/homebrew/opt/postgresql@16/bin:/usr/local/opt/postgresql@16/bin:$PATH"
  else
    echo "Bitte Node.js (ab 20) und PostgreSQL installieren, bei Mac zuerst Homebrew: https://brew.sh"
    exit 1
  fi
fi
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || { echo "Node $NODE_MAJOR ist zu alt, bitte Node 20 oder neuer."; exit 1; }

say "PostgreSQL"
if ! pg_isready -q -h 127.0.0.1 2>/dev/null && ! pg_isready -q 2>/dev/null; then
  if need brew; then brew services start postgresql@16 >/dev/null 2>&1 || true; fi
  for _ in $(seq 1 20); do pg_isready -q 2>/dev/null && break; sleep 1; done
fi
pg_isready -q || { echo "PostgreSQL läuft nicht. Starte es und versuche es erneut."; exit 1; }
if ! psql -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DB'" | grep -q 1; then
  createdb "$DB"
  echo "Datenbank '$DB' angelegt."
fi
export DATABASE_URL="${DATABASE_URL:-postgres://localhost/$DB}"

say "Programm vorbereiten"
( cd backend && npm install --no-audit --no-fund --silent )
if [ ! -d frontend/dist ] || [ "${1:-}" = "--rebuild" ]; then
  ( cd frontend && npm install --no-audit --no-fund --silent && npm run build --silent )
fi

say "Zugang"
cd backend
if [ -z "$(psql "$DATABASE_URL" -tAc 'SELECT 1 FROM users LIMIT 1' 2>/dev/null || true)" ]; then
  read -r -p "Benutzername für deinen Zugang (kleinbuchstaben, z. B. lennart): " U
  node src/cli.js create-user "$U"
else
  echo "Es gibt schon einen Zugang. Weitere: node backend/src/cli.js create-user <name>"
fi

say "Server startet auf http://127.0.0.1:$PORT  (beenden mit Strg+C)"
COOKIE_SECURE=0 PORT="$PORT" HOST=127.0.0.1 exec node src/index.js
