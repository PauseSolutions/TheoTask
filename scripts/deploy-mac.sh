#!/usr/bin/env bash
# Spielt einen geprüften Stand auf dem Mac ein: zusammenführen, ALLE Prüfungen, nur bei Grün neu bauen und den Server neu starten.
# Nutzung (auf dem Mac, im Projektordner):  scripts/deploy-mac.sh <voller-Commit-Hash>
# Der Hash muss vorher mit "git fetch" geholt sein. Bei Rot bleibt alles wie es war (Server läuft unverändert weiter).
set -euo pipefail
ROOT="${THEOTASK_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
cd "$ROOT"
SHA="${1:?Bitte den vollen Commit-Hash angeben}"
PORT="${PORT:-3000}"
# Auf dem Mac liegt die Datenbank lokal ohne Benutzer. Dieselbe Adresse nutzen die Tests (sie legen darin Wegwerf-Datenbanken an).
export DATABASE_URL="${DATABASE_URL:-postgres://localhost/theotask}"
OLD="$(git rev-parse HEAD)"

echo "==> Zusammenführen: $OLD -> $SHA"
git merge --ff-only "$SHA"

# Pakete angleichen (neue oder entfernte Abhängigkeiten), ohne die Lockfiles zu verändern
echo "==> Pakete angleichen"
for d in . backend frontend; do (cd "$d" && npm ci --no-audit --no-fund --silent); done

if ! ./scripts/check.sh; then
  echo
  echo "PRÜFUNG ROT: es wird NICHT deployt. Zurück auf den alten Stand $OLD, der Server läuft unverändert weiter."
  if git reset --keep "$OLD"; then
    for d in . backend frontend; do (cd "$d" && npm ci --no-audit --no-fund --silent) || true; done # Pakete passend zum alten Stand
  else
    echo "Zurücksetzen nicht möglich (lokale Änderungen im Weg). Der Stand liegt jetzt auf $SHA, der Server wurde aber NICHT neu gestartet und läuft mit dem alten Code weiter."
  fi
  exit 1
fi

echo "==> Server neu starten"
PID="$(lsof -tiTCP:"$PORT" -sTCP:LISTEN || true)"
[ -n "$PID" ] && kill "$PID" && sleep 1
cd backend
COOKIE_SECURE="${COOKIE_SECURE:-0}" HOST="${HOST:-0.0.0.0}" PORT="$PORT" nohup node src/index.js > /tmp/theotask-mac.log 2>&1 &
sleep 3
if curl -fsS -m 5 "http://127.0.0.1:$PORT/api/auth/status" >/dev/null; then
  echo "Server läuft auf Port $PORT, Stand: $(git -C "$ROOT" log --oneline -1)"
else
  echo "Server antwortet nicht, siehe /tmp/theotask-mac.log"; exit 1
fi
