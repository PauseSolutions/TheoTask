# Arbeitsregeln für dieses Projekt (Cockpit / TheoTask)

Diese Regeln gelten für jede Sitzung und jeden, der an diesem Repository arbeitet, auch für Claude.

## 1. Tests sind Pflicht vor jedem Deploy
- Vor **jedem** Deploy (Mac, Proxmox, überall) muss `scripts/check.sh` laufen und **grün** sein.
  Es prüft Syntax, Backend-Tests (echter Server, Wegwerf-Datenbank: Login, Sperre, CSRF, Aufgaben, Schritte, Anhänge, Sicherung), Frontend-Tests und den Frontend-Build.
- Ist es rot: **nicht deployen.** Fehler beheben, nicht die Tests abschwächen, überspringen oder löschen, um Grün zu bekommen.
- Auf dem Mac wird nur mit `scripts/deploy-mac.sh <voller-Commit-Hash>` deployt. Das Skript führt die Prüfung selbst aus, startet nur bei Grün neu und fällt bei Rot auf den alten Stand zurück.
- Bevor jemand das Proxmox-Update anstößt, `scripts/check.sh` laufen lassen und das Ergebnis mitteilen.
- Im Bericht an den Nutzer steht immer, ob die Prüfung grün war (Zahl der Tests).

## 2. Neue Funktion oder Fehler: Test dazu
- Jede neue Funktion und jeder behobene Fehler bekommt einen Test, der ohne die Änderung fehlschlägt.
- Backend: `backend/test/*.test.js` (`unit.test.js` ohne Server, `api.test.js` gegen einen echten Server).
- Frontend (reine Logik): `frontend/test/*.test.js`.
- Ausführen: `cd backend && npm test`, `cd frontend && npm test`, alles zusammen: `scripts/check.sh`.
- Voraussetzung: erreichbarer PostgreSQL-Server (`DATABASE_URL`, Standard `postgres://theotask@127.0.0.1:5432/theotask`), dessen Benutzer Datenbanken anlegen darf.
  Einmalig, falls nötig: `ALTER ROLE theotask CREATEDB;` (lokale Entwicklungsdatenbank, `scripts/dev-db.sh start`).
- Die Tests legen eine eigene Datenbank `theotask_test_…` an und löschen sie wieder. Echte Daten werden nie angefasst.

## 3. Weitere feste Regeln des Nutzers
- Bei jeder Änderung der Oberfläche die UX-Datei (Artifact „Cockpit – UX-Design“) aktuell halten.
- Änderungen sofort deployen und berichten: Commit und was sich geändert hat.
- Screenshots nur mit erfundenen Namen und der Versammlung „Musterstadt-Nord“.
- Lizenz: alle Rechte vorbehalten, niemand darf den Code nutzen. Das Repository ist nur kurz für Installation und Update öffentlich.
- Login ist Pflicht, die App startet leer, ohne Demodaten und ohne Standard-Zugang.
