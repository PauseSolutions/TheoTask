#!/usr/bin/env bash
# Prüft den ganzen Stand: Syntax, Backend-Tests (mit echtem Server und Wegwerf-Datenbank), Frontend-Tests, Frontend-Build.
# Muss grün sein, BEVOR etwas deployt wird (Mac, Proxmox, überall). Siehe CLAUDE.md.
# Braucht einen erreichbaren PostgreSQL-Server (DATABASE_URL), in dem der Benutzer Datenbanken anlegen darf (CREATEDB).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
step() { printf '\n==> %s\n' "$1"; }

step "Backend: Syntax"
for f in backend/src/*.js; do node --check "$f"; done

step "Backend: Tests (Login, Aufgaben, Schritte, Anhänge, Sicherung ...)"
(cd backend && npm test --silent 2>&1 | grep -E "^(not ok|# (tests|pass|fail))" ; test "${PIPESTATUS[0]}" -eq 0)

step "Frontend: Tests"
(cd frontend && npm test --silent 2>&1 | grep -E "^(not ok|# (tests|pass|fail))" ; test "${PIPESTATUS[0]}" -eq 0)

step "Frontend: Build"
(cd frontend && npm run build --silent >/dev/null)

printf '\nAlles grün. Deploy ist erlaubt.\n'
