#!/usr/bin/env bash
# Prüft den ganzen Stand: Typprüfung (TypeScript), Backend-Tests (mit echtem Server und Wegwerf-Datenbank), Frontend-Tests, Frontend-Build,
# Code-Prüfung (ESLint), Layout-Test im Browser (wenn ein Browser da ist).
# Muss grün sein, BEVOR etwas deployt wird (Mac, Proxmox, überall). Siehe CLAUDE.md.
# Braucht einen erreichbaren PostgreSQL-Server (DATABASE_URL), in dem der Benutzer Datenbanken anlegen darf (CREATEDB).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
step() { printf '\n==> %s\n' "$1"; }

step "Typprüfung (TypeScript, streng: Server, Oberfläche, Tests)"
if [ -d node_modules/typescript ]; then
  npm run typecheck --silent
  echo "ok"
else
  echo "NICHT GEPRÜFT: TypeScript ist auf diesem Rechner nicht installiert (im Hauptordner: npm install). Muss vorher im Container gelaufen sein."
fi

step "Code-Prüfung (ESLint: ungenutzte oder fehlende Namen, Hook-Fehler)"
if [ -d node_modules/eslint ]; then
  npm run lint --silent
  echo "ok"
else
  echo "NICHT GEPRÜFT: ESLint ist auf diesem Rechner nicht installiert (im Hauptordner: npm install). Muss vorher im Container gelaufen sein."
fi

step "Backend: Tests (Login, Aufgaben, Schritte, Anhänge, Sicherung ...)"
(cd backend && npm test --silent 2>&1 | grep -E "^(not ok|# (tests|pass|fail))" ; test "${PIPESTATUS[0]}" -eq 0)

step "Frontend: Tests"
(cd frontend && npm test --silent 2>&1 | grep -E "^(not ok|# (tests|pass|fail))" ; test "${PIPESTATUS[0]}" -eq 0)

step "Frontend: Build"
(cd frontend && npm run build --silent >/dev/null)

# Layout-Test im echten Browser (sechs Bildschirmbreiten, alle Seiten): nichts darf überlaufen, kein Fenster aus dem Bild ragen.
# Braucht Playwright mit Chromium (im Container vorhanden, auf dem Mac normalerweise nicht). Dort wird er NICHT still übersprungen,
# sondern es steht deutlich "NICHT GEPRÜFT" da, und die Regel verlangt, ihn vorher im Container laufen zu lassen (CLAUDE.md).
step "Layout-Test (Browser, 6 Bildschirmbreiten)"
if [ "${LAYOUT_TEST:-auto}" = "skip" ]; then
  echo "NICHT GEPRÜFT: Layout-Test ausdrücklich übersprungen (LAYOUT_TEST=skip). Er muss vorher im Container gelaufen sein."
elif node -e "require('playwright')" >/dev/null 2>&1; then
  (cd backend && npm run test:layout --silent 2>&1 | grep -E "^(not ok|    not ok|# (tests|pass|fail))" ; test "${PIPESTATUS[0]}" -eq 0)
else
  echo "NICHT GEPRÜFT: kein Browser (Playwright) auf diesem Rechner. Der Layout-Test muss vorher im Container gelaufen sein."
fi

printf '\nAlles grün. Deploy ist erlaubt.\n'
