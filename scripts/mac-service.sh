#!/bin/bash
# TheoTask auf dem Mac dauerhaft laufen lassen (startet beim Anmelden, startet sich bei Absturz neu).
#   scripts/mac-service.sh install    einrichten und starten (auch zum Aktualisieren: baut neu und startet neu)
#   scripts/mac-service.sh restart    nur neu starten
#   scripts/mac-service.sh stop       anhalten
#   scripts/mac-service.sh status     läuft es?
#   scripts/mac-service.sh log        letzte Zeilen des Protokolls
# Voraussetzung: Node.js und PostgreSQL (brew services start postgresql@16), Datenbank "theotask" angelegt.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="de.theotask.server"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/theotask.log"
DOMAIN="gui/$(id -u)"
PORT="${PORT:-3000}"
DB="${DATABASE_URL:-postgres://localhost/theotask}"

case "${1:-status}" in
  install)
    NODE="$(command -v node)" || { echo "Node.js nicht gefunden."; exit 1; }
    ( cd "$ROOT/backend" && npm install --no-audit --no-fund --silent )
    ( cd "$ROOT/frontend" && npm install --no-audit --no-fund --silent && npm run build --silent )
    mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    cat > "$PLIST" <<PLISTEOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>src/index.js</string></array>
  <key>WorkingDirectory</key><string>$ROOT/backend</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PORT</key><string>$PORT</string>
    <key>HOST</key><string>127.0.0.1</string>
    <key>COOKIE_SECURE</key><string>0</string>
    <key>DATABASE_URL</key><string>$DB</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLISTEOF
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    launchctl bootstrap "$DOMAIN" "$PLIST"
    launchctl kickstart -k "$DOMAIN/$LABEL"
    echo "TheoTask läuft dauerhaft auf http://127.0.0.1:$PORT (Protokoll: $LOG)"
    ;;
  restart) launchctl kickstart -k "$DOMAIN/$LABEL"; echo "Neu gestartet." ;;
  stop) launchctl bootout "$DOMAIN/$LABEL" && echo "Angehalten." ;;
  status) launchctl print "$DOMAIN/$LABEL" 2>/dev/null | grep -E "state|pid" || echo "Nicht eingerichtet oder angehalten." ;;
  log) tail -n 40 "$LOG" ;;
  *) echo "Befehle: install | restart | stop | status | log" ;;
esac
