#!/usr/bin/env bash
# Lokale Entwicklungs-Datenbank (nur 127.0.0.1, Unix-Socket-Anmeldung, kein Passwort nötig).
# Nutzung: scripts/dev-db.sh start | stop | status
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGDATA="$ROOT/.pgdata"
PGBIN="$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)"
RUN_AS=""
if [ "$(id -u)" = "0" ]; then
  id postgres >/dev/null 2>&1 || useradd -m postgres
  RUN_AS="su postgres -c"
fi
run() { if [ -n "$RUN_AS" ]; then $RUN_AS "$*"; else bash -c "$*"; fi; }

case "${1:-start}" in
  start)
    if [ ! -d "$PGDATA" ]; then
      mkdir -p "$PGDATA"; [ -n "$RUN_AS" ] && chown postgres "$PGDATA"
      run "$PGBIN/initdb -D '$PGDATA' -A trust -E UTF8 --locale=C.UTF-8 >/dev/null"
    fi
    run "$PGBIN/pg_ctl -D '$PGDATA' -l '$PGDATA/log' -o \"-c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp\" -w start" || true
    run "psql -h 127.0.0.1 -d postgres -tc \"SELECT 1 FROM pg_roles WHERE rolname='theotask'\" | grep -q 1 || psql -h 127.0.0.1 -d postgres -c 'CREATE ROLE theotask LOGIN'"
    run "psql -h 127.0.0.1 -d postgres -tc \"SELECT 1 FROM pg_database WHERE datname='theotask'\" | grep -q 1 || createdb -h 127.0.0.1 -O theotask theotask"
    echo "Datenbank läuft: postgres://theotask@127.0.0.1:5432/theotask"
    ;;
  stop) run "$PGBIN/pg_ctl -D '$PGDATA' -m fast stop" ;;
  status) run "$PGBIN/pg_ctl -D '$PGDATA' status" ;;
esac
