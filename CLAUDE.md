# Arbeitsregeln für dieses Projekt (Cockpit / TheoTask)

Diese Regeln gelten für jede Sitzung und jeden, der an diesem Repository arbeitet, auch für Claude.

## 1. Tests sind Pflicht vor jedem Deploy
- Vor **jedem** Deploy (Mac, Proxmox, überall) muss `scripts/check.sh` laufen und **grün** sein.
  Es prüft Syntax, Backend-Tests (echter Server, Wegwerf-Datenbank: Login, Sperre, CSRF, Aufgaben, Schritte, Anhänge, Sicherung), Frontend-Tests und den Frontend-Build.
- Die **Code-Prüfung** (`npm run lint` im Hauptordner, ESLint) findet ungenutzte oder nicht definierte Namen und Hook-Fehler. Sie läuft in `check.sh` und muss ohne Fehler durchlaufen. Neue Warnungen und Fehler nicht mit Ausnahmen wegschalten, sondern den Code reparieren.
- Der **Layout-Test** (`cd backend && npm run test:layout`) öffnet alle Seiten in sechs Bildschirmbreiten (1440 bis 320 px) in einem echten Browser und prüft: nichts läuft über, kein Text ragt aus Kacheln oder Karten, die Seite wird nicht breiter als der Bildschirm, Fenster liegen im Bild, Konsole sauber. Er läuft im Container (dort ist Chromium). Auf dem Mac gibt es keinen Browser, dort steht in `check.sh` „NICHT GEPRÜFT“. Darum gilt: **vor jedem Push den Layout-Test im Container laufen lassen** und das im Bericht nennen.
- Ist es rot: **nicht deployen.** Fehler beheben, nicht die Tests abschwächen, überspringen oder löschen, um Grün zu bekommen.
- Auf dem Mac wird nur mit `scripts/deploy-mac.sh <voller-Commit-Hash>` deployt. Das Skript führt die Prüfung selbst aus, startet nur bei Grün neu und fällt bei Rot auf den alten Stand zurück.
- Bevor jemand das Proxmox-Update anstößt, `scripts/check.sh` laufen lassen und das Ergebnis mitteilen.
- Im Bericht an den Nutzer steht immer, ob die Prüfung grün war (Zahl der Tests).

## 2. Neue Funktion oder Fehler: Test dazu
- Jede neue Funktion und jeder behobene Fehler bekommt einen Test, der ohne die Änderung fehlschlägt.
- Backend: `backend/test/*.test.js` (`unit.test.js` ohne Server, `api.test.js` gegen einen echten Server).
- Frontend (Vitest + Testing Library, jsdom): `frontend/test/*.test.{ts,tsx}` – reine Logik, Komponenten und die ganze App mit gespielter Schnittstelle. Abdeckung: `cd frontend && npm run test:coverage`.
- Backend in-process (ohne Server): `backend/test/unit.test.ts`, `backend/test/modules.test.ts` (Prüfungen, Anmeldung/Sperre, Sicherungsformat, Excel, ZIP).
- Aussehen (Überlauf, Breiten, Fenster): `backend/layout/layout.test.js`. Jede neue Seite oder jedes neue Bedienteil, das umbrechen oder überlaufen könnte, bekommt dort Daten oder eine Prüfung dazu.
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

## Aufbau und Regeln für neuen Code

- Aufbau und Ordner stehen im README (Abschnitt „Aufbau“).
- Neue Schnittstellen kommen in eine passende Datei unter `backend/src/routes/` (nicht in `index.js`). Jede Schnittstelle muss die Anmeldung verlangen, das prüft ein Test automatisch.
- Neue Seiten: eine Datei pro Seite unter `frontend/src/views/`; wird sie länger als etwa 150 Zeilen, Teile in einen Unterordner auslagern.
- Neue Gestaltung in die passende Datei unter `frontend/src/styles/` (Reihenfolge der Importe in `main.jsx` nicht ändern, sonst ändert sich, was gewinnt).

## TypeScript

- Alles ist TypeScript im strengen Modus (`npm run typecheck` muss ohne Fehler laufen, ist Teil von `check.sh`). Kein `any` ohne Grund, keine Ausnahmen mit `@ts-ignore`. Antworten der Schnittstelle bekommen beim Aufruf einen Typ: `api.get<Card[]>(...)`.
- Gemeinsame Typen (Karte, Person, Projekt, ...) stehen in `shared/types.ts`, Server und Oberfläche benutzen dieselben.
- Der Server läuft ohne Build direkt mit Node (ab 22.18). Darum nur „löschbare“ TypeScript-Syntax: keine `enum`, keine `namespace`, keine Parameter-Eigenschaften im Konstruktor. Relative Importe enden auf `.ts` bzw. `.tsx`, Typen werden mit `import type` geholt.
- Rückfallpunkt vor der Umstellung auf TypeScript: Commit `ec17273` (Stand vom 12.12.2026, auf `main` bis zum Abschluss der Umstellung).

## Windows-App (`desktop/`)
- Eigenständiger Installer: Launcher (`launcher.cjs`, läuft mit Node ohne Konsole) + PostgreSQL + gebündelter Server (esbuild, eine Datei `server.mjs`; `schema.sql` muss daneben liegen) + Edge im App-Modus als Fenster. Gebaut per GitHub Actions „Windows-Installer“ (legt ein Release an) oder `cd desktop && npm run dist`. Änderungen an Server/Oberfläche kommen beim nächsten Bau automatisch mit.
- Liest der Server beim Start weitere Dateien neben dem Code (wie `schema.sql`), muss `desktop/scripts/prepare.mjs` und `desktop/test/*.test.mjs` sie mitnehmen, sonst startet die Windows-App nicht.
- Tests: `cd desktop && npm test` (Linux mit PostgreSQL; nicht Teil von `check.sh`, weil der Mac das nicht hat). Auf Windows ist nichts davon automatisch getestet: dem Nutzer immer ehrlich „ungetestet auf Windows“ sagen.
