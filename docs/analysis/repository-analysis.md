# Repository-Analyse

Referenz: [cloud7too9/Server-Panel_iPad](https://github.com/cloud7too9/Server-Panel_iPad), Branch `main`, Commit `e8e219d93d2fdbac1b09607fc2a9145f25e65ce7` (10.12.2026 21:14:02 UTC), `panel.js` Blob `e5dd37d93c0652737a88aac5bece48f5af6739df`, 1.350 Zeilen. Commit und Blob wurden beim Erstellen des Übergabepakets über GitHub geprüft. [Referenzcode](https://github.com/cloud7too9/Server-Panel_iPad/blob/e8e219d93d2fdbac1b09607fc2a9145f25e65ce7/panel.js).

## Dateibestand des analysierten Stands
```text
Server-Panel_iPad/
├── .github/workflows/test.yml
├── .gitignore
├── README.md
├── package.json
├── panel.js
└── test/panel.test.js
```
`panel.js` ca. 52 KB (inkl. eingebettetem HTML, CSS, JS), `panel.test.js` ca. 18 KB / 444 Zeilen. Node 18+, CommonJS, sieben Node-Standardmodule, keine externen npm-Abhängigkeiten. `npm start` → node panel.js; `npm test` → node --test. GitHub-Workflow vorhanden.

## Erprobter Ansatz
- Release-Download statt Git-Clone. Öffentliches GitHub-Repo, stabil/vorab, drei Pflicht-Assets.
- `bundle.js` wird per nativem require im gemeinsamen Prozess geladen; App-HTTP-Server auf eigenem Port. Init, handle, optional stop; Cache bei Wechsel löschen. `global.__IPAD_HOST__ = true` verhindert autonomen App-Server bei vertragskonformen Apps.
- Versionsdaten separat; aktuelle und vorherige Version, JSON-State, App-Daten außerhalb der Versionsordner. Soll-Zustand `wantRunning` nach Neustart wiederherstellen.
- UI: Repo-Anbindung, Status, aktuelle/neueste Version, WLAN-Adresse, Logs, Start/Stop/Restart, manuelle Suche, Update, Rollback, Entfernen; automatische Updates standardmäßig aktiv. Polling, kein Framework.
- App-Queue pro ID; Limits, Fehlerfelder, Blockierung einer fehlerhaften Version bei Auto-Update. Prüfintervall standardmäßig 30 min. Rollback prüft Start, nicht alle fachlichen Endpunkte.
- Panel standardmäßig localhost; Apps auf 0.0.0.0. Host-Header- und JSON-Content-Type-Prüfung; keine eigene Authentifizierung. Im gemeinsamen Prozess keine Isolation.

## Soll-Ist-Abgleich
| Anforderung | Wiederverwendung / Lücke |
|---|---|
| ANF-01 | parseRepo/repoId/addApp, GitHub-Client, Download und Installer übernehmen; private Repos, Token, Owner-Platzhalter und ggf. Clone fehlen. |
| ANF-02 | checkApp/autoCheck/updateApp/rollbackApp/switchTo/install/cleanupVersions übernehmen; Startprüfung bereits vorhanden, weitergehende Prüfung fehlt. |
| ANF-03 | Kein Admin-Integrationsvertrag; vorhandene Öffnen-Links sind keine zentrale Integration. |
| ANF-04 | Manifest, Prüfsumme, init/handle/stop als Basis; formale Ausarbeitung später. |

## Zuordnung
Vorhandene Funktionen sind in `dependency-analysis.md` und dateibezogen in `migration-plan-v1.md` erfasst. Konfiguration, Utils, Logging, Storage und HTTP-Helfer sind überwiegend direkt auslagerbar. install/startApp/panelRoute müssen entlang ihrer Zuständigkeiten getrennt werden; Frontend-Controller löst Importzyklen. Keine Neuentwicklung der vorhandenen Versions- oder Laufzeitlogik.

## Testgrundlage
Die bestehende Testsuite startet das Panel als separaten Prozess mit temporären Daten und simuliert GitHub. Laut README werden Anbindung, Updates, Vorabversionen, kaputte Releases, Rollback und Neustart geprüft. Hilfsfunktions-Tests verwenden `__PANEL_NO_START__`. Im MIG-00 genaue Testfälle und Baseline-Ausgabe erfassen. Branch `aufgabenliste` enthält Beispiel-App; Releases des Repos gehören laut README zu dieser App, nicht zum Panel. Nicht als Produktions-Panel-Release missverstehen.

## Grenzen der Analyse
Statische Sichtung des Quellcodes und der README; keine Testausführung, keine iPad-Laufzeitmessung, keine Änderungen am Repository. Nutzer berichtet von einem erfolgreichen Testlauf; dies ist keine unabhängig verifizierte Abnahme. Bundling-Technologie und konkrete neue Datenpfade sind offen.
