# Dateibezogener Migrationsplan – V1 (finalisierte Planungsgrundlage)

Stand: 11.12.2026. Referenz: `e8e219d93d2fdbac1b09607fc2a9145f25e65ce7`. Verbindlich sind AE-01–AE-11 in `../architecture/architecture-decisions.md`. Dieser Plan ersetzt die älteren Entwürfe mit dauerhaftem Root-Einstiegspunkt bzw. zwingend unveränderter Betriebsstruktur. Zielstruktur in `../architecture/architecture-v1.md`, genaue Schnittstellen in `../architecture/module-interfaces-v1.md`, Ist-Funktionsabhängigkeiten in `dependency-analysis.md`.

## Regeln
M = verschieben, T = aufteilen, K = kapseln, V = verbinden, N = technisch notwendige neue Datei. Sämtliche Abschnitte zunächst offen. Keine neuen fachlichen Features. Bestehende API, Fehlertexte/-codes, Kontrollfluss, externe App-Verträge, Node-18-Laufzeitmodell und Benutzeroberfläche erhalten. Keine ungefragte Risikobehebung. AE-07/11 erlauben Änderungen an Einstieg und Betriebsverzeichnissen, keine implizite Zustimmung zu Datenverlust oder Änderungen am fachlichen Datenmodell. Quellcode in kleinen Schritten migrieren; bis neuer Einstieg funktioniert kann alte panel.js temporär als Brücke dienen. Jeder Schritt mit Tests; keine Migrationsfolge fortsetzen, wenn ein neuer Fehler ungeklärt ist. Zeilenangaben beziehen sich auf den Referenzstand, Funktionsnamen sind maßgeblich.

## MIG-00 – Ausgangszustand sichern
- Git-Status/Branch/HEAD prüfen, Referenzcommit vergleichen, bestehende fremde Änderungen nicht überschreiben. Eigenen Branch `refactor/modular-architecture` (empfohlener Name) anlegen; main unverändert lassen.
- Node-Version, vorhandene npm-Skripte, CI und Testdatei prüfen. `npm test` vor Codeänderungen ausführen; Ergebnisse mit konkreten Befehlen, Pass/Fail und Gründen dokumentieren. Keine Baseline-Fehler kaschieren. Temporäre Testdaten verwenden.
- Ein-Datei-Build früh als kleinen isolierten Spike prüfen: native externe Modul-Ladung und Cache, eingebettetes HTML, Basisverzeichnis, Node 18. Keine Technologie vorgeben; Entscheidung begründen, danach vollständigen Build in MIG-13 realisieren. Spike nicht als fertige Migration ausgeben.
- Neue Pfadstruktur bzw. Beibehaltung der bisherigen entscheiden und dokumentieren; AE-11 lässt beides zu. Bei vorhandenem Datenbestand sichern oder eine gesondert abgestimmte Migration vorsehen. Keine Löschung durch Start oder Tests.

Abnahme: Referenzstand, tatsächliche Testergebnisse, Arbeitsbranch und Pfad-/Build-Entscheidungsstand dokumentiert; mögliche Blocker benannt.

## MIG-01 – Konfiguration und gemeinsame Grundlagen (M/N/T)
| Zieldatei | Aufgabe / Quelle | Exporte | Importe / Zustand / Anpassung |
|---|---|---|---|
| `backend/config.js` | Konfiguration (Z. 35–57) | PANEL, PANEL_PORT, PANEL_BIND, PANEL_HOSTS, DATA_DIR, STATE_FILE, CHECK_MINUTES, GITHUB_API, MAX_BODY, MAX_DOWNLOAD, LOG_LINES | path, process; kein mutable State. Basisverzeichnis nicht aus neuem Modul-__dirname versehentlich ableiten; expliziten Startkontext verwenden. Host-Flag in Einstieg, nicht Config. |
| `shared/contracts/constants.js` | REQUIRED_ASSETS | REQUIRED_ASSETS | keine; gemeinsam für Git und Contracts. |
| `shared/contracts/types.js` | JSDoc aus App-/Release-/Runtime-/API-Typen | keine Laufzeitexporte nötig | keine Laufzeitimporte; AE-08 niedrige Priorität, ggf. in späterem Abschnitt vervollständigen. |
| `backend/utils/errors.js` | PanelError, errText | PanelError, errText | keine; identische Klasse überall importieren (instanceof). |
| `backend/utils/time.js` | clock | clock | keine |
| `backend/utils/timeout.js` | withTimeout | withTimeout | keine; Promise.race/Timer unverändert. |

Standards: PANEL_PORT 3000, BIND 127.0.0.1, HOSTS leer, CHECK_MINUTES 30, GITHUB_API GitHub-API. DATA_DIR bisher panel-data neben Einstieg; AE-11 ermöglicht Anpassung, PANEL_DATA Override erhalten. Größen 1/20 MiB, Logs 300. Abnahme: Config-/Env-Werte, Hilfsfunktionen, Fehlertyp und festgelegte Datenpfade funktionieren; Baseline-Tests bestehen.

## MIG-02 – Grundlegende Infrastruktur (M/K/T)
| Zieldatei (`backend/infrastructure/`) | Quelle / Aufgabe | Exporte | Importe / Zustand |
|---|---|---|---|
| `logging/logger.js` | addLog, panelLog, direkte Log-Zugriffe API | addLog, panelLog, getLogs, clearLogs | utils/time, config; private logs-Map. |
| `filesystem/atomic.js` | writeAtomic | writeAtomic | fs; kein State. |
| `filesystem/versions.js` | technische fs-Operationen aus install/cleanupVersions/switchTo/DELETE | writeVersion, removeDirectory, listDirectories | fs, path; kein State. |
| `network/http-client.js` | httpGet | httpGet | http, https, config; kein State. |
| `network/http-helpers.js` | readBody, send | readBody, send | config; kein State. |
| `network/addresses.js` | lanAddresses | lanAddresses | os; kein State. |

`writeVersion(dir,files)` bewahrt tmp-Verzeichnis → schreiben → Ziel entfernen → umbenennen, bei Fehler tmp löschen. `listDirectories` behält tatsächliches readdirSync-Verhalten; Fehlerbehandlung beim Aufrufer wie bisher. `removeDirectory` rekursiv/force. Keine Löschentscheidung in Infrastruktur. Logs.get/delete durch Getter/Clear ersetzen. HTTP-GET mit max. 5 Weiterleitungen, 20 MiB und 30 s Socket-Timeout; readBody 1 MiB, 413; keine Node-fetch-Umstellung. Abnahme: Logging, Dateisystem-, HTTP- und Limit-Verhalten wie bisher.

## MIG-03 – Persistenz (M/K)
| Zieldatei (`backend/infrastructure/storage/`) | Quelle / Aufgabe | Exporte | Importe / Zustand |
|---|---|---|---|
| `state.js` | loadState/saveState/findApp + direkte state.apps-Operationen | loadState, saveState, getApps, findApp, registerApp, unregisterApp | fs/path/config/filesystem/atomic/logging/logger/utils/errors; private mutable state-Referenz. |
| `paths.js` | appDir und ggf. zentralisierte weitere Pfade | appDir (ggf. Pfadhelfer) | path/config; kein State. |

`getApps()` flache Kopie, App-Objekte mutable. register/unregister verändern Liste, speichern nicht selbst. Speichern an bisherigen Stellen. Defektes JSON umbenennen und loggen, ENOENT tolerieren. Datei-/Datenpfade gemäß MIG-00, AE-11: Struktur frei, kein unautorisierter Datenverlust. Versionen getrennt von App-Daten. Relative `dir`-Werte konsistent zur Datenbasis; vorhandenen Zustand ggf. explizit migrieren statt stillschweigend ungültig machen. Abnahme: Lade-/Speicher-/Fehlerpfade, Referenzen, Neustart und dokumentierte Datenpfadänderungen geprüft.

## MIG-04 – GitHub-Kommunikation (M/T)
| Zieldatei (`backend/infrastructure/git/`) | Quelle / Aufgabe | Exporte | Importe |
|---|---|---|---|
| `github-client.js` | githubApi, downloadAsset | githubApi (intern), downloadAsset | network/http-client, config, utils/errors, utils/time |
| `releases.js` | latestRelease | latestRelease | github-client, shared/contracts/constants, utils/errors |

Kein Zustand, keine Mutation der App, keine Installation. Erste 30 Releases, erstes passendes, Drafts überspringen, Vorab nur passender Kanal, Pflicht-Assets alle vorhanden. Rate-Limit-/Fehlertexte bewahren. Abnahme: Mock-Releases/Downloads, stabile und Vorab-Kanäle, fehlende Assets und Fehler. Keine Authentifizierung oder Clone ergänzen.

## MIG-05 – Vertragsprüfung (T)
| Zieldatei (`backend/modules/contracts/`) | Quelle / Aufgabe | Exporte | Importe / interne Funktionen |
|---|---|---|---|
| `checksum.js` | sha256 + Prüfsummenblock install | validateChecksum | crypto, utils/errors; sha256 privat |
| `manifest.js` | JSON-/Port-/Node-Prüfung install | parseManifest, validateManifest | utils/errors |
| `app-contract.js` | init/handle-Prüfung startApp, Pflicht-Assets | validateAppModule, getRequiredAssets | utils/errors, shared/contracts/constants |

Kein Zustand, keine Storage-Abhängigkeit. Context `{appId,panelPort,nodeMajor,occupiedPorts:[{port,appId,name}]}`; andere Apps anhand ID ausschließen. Portkonflikt-Name und Prüf-/Fehlerreihenfolge erhalten. `validateAppModule` erst nach require; bei Fehler Cache wie bisher bereinigen. Keine strengere Prüfung als Ist-Code. Abnahme: gültige/ungültige Checksums, Manifest/Port/Node-Konflikt, fehlende Funktionen, Status und Meldungen gleich.

## MIG-06 – Laufzeitinfrastruktur (M/K/T)
| Zieldatei (`backend/infrastructure/runtime/`) | Quelle / Aufgabe | Exporte | Importe / Zustand |
|---|---|---|---|
| `registry.js` | running-Map | isRunning, getRunning, registerRunning, unregisterRunning | keine; private Map |
| `module-loader.js` | forgetModule und require(file) aus startApp | loadModule, forgetModule | native CommonJS-Laufzeit; keine eigene Registry |
| `server.js` | listen, closeServer, http.createServer | createServer, listen, closeServer | http |
| `app-handler.js` | appHandler | appHandler | network/http-helpers, logging/logger, utils/errors, utils/timeout |

App-Server 0.0.0.0, Panel-Server separat. Cache native require.resolve/require.cache, externe Bundle-Dateien nicht in den Panel-Build aufnehmen. HTTP-Handling wie bisher, Timeout 30 s, closeServer 3 s, closeAllConnections falls verfügbar. Abnahme: externer Modul-Load/Reload, App-HTTP-Server, Port/Stop und Cache-Verhalten funktionieren.

## MIG-07 – Aktionskoordination (M/K)
| Zieldatei (`backend/core/actions/`) | Quelle / Aufgabe | Exporte | Importe / Zustand |
|---|---|---|---|
| `queue.js` | exclusive | exclusive, getBusy | keine; private queues und busy |
| `execute.js` | withApp | withApp | queue, storage/state, utils/errors; kein State |

`exclusive` serialisiert je ID, unabhängige IDs parallel. `withApp` findet App innerhalb Queue, schreibt/löscht error bzw. checkError und speichert nur sofern App noch existiert. Kein inneres Lock derselben ID. Abnahme: Serialisierung, Busy, Fehlerfortsetzung und Fehlerfelder wie bisher.

## MIG-08 – Dienstverwaltung (T/V)
`backend/modules/services/lifecycle.js` – Start, Stop und Restart. Quelle: startApp, stopApp, callStop, Restart-Callback. Exporte: `startApp`, `stopApp`, `restartApp`, `isRunning`; privat: callStop. Keine eigenen Zustände. Importe: runtime/{registry,module-loader,server,app-handler}, storage/paths, logging/logger, contracts/app-contract, utils/{errors,timeout}, config, fs/path.

Startschritte: Registry prüfen → current prüfen → Installationsdatei bestimmen → Cache löschen/Modul laden → Vertragsprüfung → App-Datenpfad erstellen → init(ctx) 20 s → Server erzeugen/listen → Registry → Log. Fehlerpfade einschließlich callStop, Cache und Port-Fehler unverändert. stop: Registry zuerst entfernen → closeServer → optional stop() 5 s → Cache löschen → Log. Restart nur stop/start; `wantRunning` wird weiterhin vom aufrufenden API-Workflow gesetzt, nicht von Lifecycle. Abnahme: Start/Stop/Restart, Timeout, Init-/Require-/Portfehler, Statusunterschied zwischen Soll und Ist.

## MIG-09 – Versionsverwaltung (M/T/V)
| Zieldatei (`backend/modules/versions/`) | Quelle / Aufgabe | Exporte / privat | Importe |
|---|---|---|---|
| `compare.js` | parseVersion, isNewer | isNewer; parseVersion privat | keine |
| `installer.js` | install | install | git/github-client, contracts/{checksum,manifest}, storage/state, storage/paths falls benötigt, filesystem/versions, logging/logger, config, path |
| `switcher.js` | switchTo, cleanupVersions | switchTo (modulintern); cleanupVersions privat | services/lifecycle, storage/{state,paths}, filesystem/versions, logging/logger, utils/errors, config, path |
| `updater.js` | checkApp, updateApp, rollbackApp, noReleaseText | alle vier | compare, installer, switcher, git/releases, storage/state, shared/contracts/constants, utils/errors |
| `scheduler.js` | autoCheck | autoCheck | updater, compare, installer, switcher, core/actions/execute, storage/state, logging/logger, utils/errors |

Kein eigener zentraler Zustand. install: drei Downloads in alter Reihenfolge, Prüfungen, Kontext aus getApps, schreiben, InstalledVersion erzeugen; keine Registrierung. switchTo: stop, current/previous ändern, save, ggf. start, bei Fehlschlag alten Zustand zurücksetzen/erneut starten; fresh-Fehlerdatei löschen und skip markieren; cleanup nach Erfolg. Keine zusätzliche Health-Prüfung. Versionsvergleich unverändert (keine neue SemVer). checkApp: lastCheck/latest und save; updateApp: check, install falls neuer, switch, skip löschen; rollbackApp: previous und skip; autoCheck iteriert Snapshot, `withApp` je App genau einmal. Timer bleibt in main. Abnahme: manuelle/Auto-Updates, Skip, Prerelease, Rollback, Datenkontinuität und Cleanup, gestoppte Apps bleiben gestoppt.

## MIG-10 – Repository-Verwaltung (M/T/V)
| Zieldatei (`backend/modules/repositories/`) | Quelle / Aufgabe | Exporte | Importe |
|---|---|---|---|
| `identity.js` | parseRepo, repoId | parseRepo, repoId | utils/errors |
| `repository-service.js` | addApp + PATCH/DELETE-Logik | addApp, configureApp, removeApp | identity, versions/{installer,updater}, git/releases, services/lifecycle, core/actions/{queue,execute}, storage/{state,paths}, filesystem/versions, logging/logger, utils/errors |

addApp: doppelte ID vor/in exclusive prüfen, bestehendes Initialobjekt, Release suchen/installieren, register/save, Start versuchen; bei Fehler installierte App behalten und wantRunning=false, Fehler/Meldung wie bisher. configureApp: Kanalwechsel validieren, latest/skip zurücksetzen, autoUpdate wie bisher, save; ungesperrt. removeApp: withApp einmal, stop, unregister, save, App-Dateien inkl. Daten ausdrücklich löschen, clearLogs, panelLog. Abnahme: Anbindung/Mehrfachanbindung, Konfigurations- und Löschverhalten identisch.

## MIG-11 – API (M/T/V)
| Zieldatei (`backend/api/`) | Quelle / Aufgabe | Exporte | Importe |
|---|---|---|---|
| `security.js` | hostAllowed, parseJsonBody | beide | net, config, utils/errors |
| `presenter.js` | view | view | versions/compare, services/lifecycle, core/actions/queue |
| `router.js` | panelRoute, json | createPanelRouter, json | security, presenter, repositories/repository-service, versions/{updater,compare}, services/lifecycle, core/actions/execute, storage/state, logging/logger, network/addresses, config, utils/errors |
| `handler.js` | panelHandler | createPanelHandler | router (json), security, network/http-helpers, logging/logger, utils/errors |

Kein eigener Zustand. Router per `createPanelRouter(frontendHtml)` und Handler per `createPanelHandler(router)` erzeugen. HTML injizieren, Router liest keine Dateien. `json` liegt in router statt handler, um Importzyklus zu vermeiden. GETs verwenden getApps/view/getLogs; PATCH/DELETE delegieren. API behält `withApp` für start/stop/restart/check/update/rollback; kein zweites Lock für add/remove. wantRunning und checkError korrekt setzen. Host-Check vor Body-Lesen. Abnahme: alle Routen, Formate, Status, Fehler und Presenter-Felder gemäß `dependency-analysis.md` unverändert; Test-HTML injizierbar.

## MIG-12 – Frontend (M/T/K/V)
| Zieldatei (`frontend/`) | Quelle / Aufgabe | Exporte | Importe / Zustände |
|---|---|---|---|
| `index.html` | HTML aus FRONTEND | – | CSS/Browser-Bundle einbinden, vom Build inline zusammensetzbar. |
| `styles/main.css` | style aus FRONTEND | – | bestehende CSS-Regeln unverändert. |
| `scripts/api.js` | api | api | Browser-APIs |
| `scripts/state.js` | UI-State | getState | private UI-State-Referenz |
| `scripts/dom.js` | $, h | $, h | DOM |
| `scripts/format.js` | when, appUrl | when, appUrl | Date/location |
| `components/connection.js` | setConnected | setConnected | scripts/dom |
| `components/toast.js` | toast | toast | scripts/dom; toast.t |
| `components/logs.js` | refreshLogs | refreshLogs | scripts/{api,state,dom}; Toggle im Controller |
| `components/app-card.js` | renderApp | renderApp | scripts/{dom,format}; lokale Button-Helfer, Event-Callbacks injiziert |
| `scripts/polling.js` | loadPanel, refresh | createPolling → loadPanel/refresh | api, state, dom, components/{connection,toast,logs}; render injiziert |
| `scripts/actions.js` | act, patch, Formular-Submit | createActions → act/patch/handleAddSubmit | api, state, dom, components/toast; LABELS privat; render/refresh injiziert |
| `main.js` | render, DOM-Ereignisse, Initialisierung | keine erforderlich | scripts/{polling,actions,state,dom}, components/{app-card,logs} |

`renderApp(app,{pending,lan,logOpen,onAction,onConfigure,onLogToggle})` erhält keine direkten Action-/Polling-Imports. Controller verbindet Fabriken mit Callbacks; Formular-Submit delegieren, Panel-/App-Log-Toggle erhalten. Signaturen, Zeitlimits und Polling-Intervalle siehe Schnittstellendokument. Kein UI-Redesign. Browser-JS muss vom Build in eine im Node-Lab-Browser ausführbare Form gebracht werden; kein Browser-require voraussetzen. Abnahme: identische DOM-IDs, CSS, Bedienung/Fehlertexte, Log-/Statusanzeige, Polling, keine Importzyklen; Browser-Syntax und Bedienbarkeit prüfen.

## MIG-13 – Initialisierung, Build, Projektdateien (N/V/T)
| Datei | Auftrag / Quelle | Exporte / Importe / Anpassung |
|---|---|---|
| `backend/main.js` | bisheriges main, neuer Quell-Einstieg | main und ggf. Testexporte; config, storage/state, logging, API-Fabriken, services/lifecycle, actions/execute, scheduler, network/addresses, runtime/server, utils/errors, HTML-Bereitstellung. |
| `scripts/build.js` | neues Build-Tooling | Frontend HTML/CSS/JS einbetten, Node/CommonJS bundle; reproduzierbar dist/panel.js erzeugen. Ggf. kleine separate Adapterdatei für HTML-Bereitstellung. |
| `dist/panel.js` | generiertes Artefakt | eigenständige Datei; bisherige vier Exporte, Test-Guard, native externe require. Nie manuell editieren. |
| Root-`panel.js` | bisherige Datei | nach erfolgreichem Übergang entfernen (AE-07). |
| `package.json` | Start/Build/Test-Skripte | npm start neuer Einstieg, npm test Quellen, npm run build, npm run test:dist; main auf passenden Einstieg umstellen; Node >=18, ggf. reine Dev-Abhängigkeiten. |
| `test/panel.test.js` | bestehende Verhaltenstests | Testziel parametrisieren, Unit-Import/Test-Guard anpassen; fachliche Assertions nicht abschwächen. |
| `.github/workflows/test.yml` | vorhandene CI | Build, Quellen- und Bundle-Tests integrieren; Node-18-Kompatibilität sicherstellen. |
| `.gitignore` | bestehende Ignore-Regeln | Betriebsdaten und generierte Dateien nach begründeter Auslieferungsstrategie behandeln, keine Tokens. |
| `README.md` | bestehende Dokumentation | Start, Build, Test, neue Struktur/Pfade und iPad-Auslieferung erläutern; bisherigen Vertrag/Sicherheitswarnungen erhalten. |

Startreihenfolge: Host-Flag setzen (auch bisherige Import-Semantik berücksichtigen), loadState, globale Fehlerbehandlung, Panel-Server erstellen/listen initiieren, zuvor gewünschte Apps via withApp starten, nach Promise.all autoCheck und setInterval wenn CHECK_MINUTES > 0. Nicht ungewollt auf Server-listen-Callback warten, falls Ist-Code das nicht tut. `__PANEL_NO_START__` verhindert Start, nicht nötige Testexporte.

Frontend-Bereitstellung: fertiges HTML (inkl. eingebetteter CSS/JS) bei Quellenstart und Bundle an Router übergeben. Im Bundle keine Dateisystemabhängigkeit von HTML-/CSS-/JS-Quellen. Technischen Spike aus MIG-00 auswerten, Bundler begründet auswählen, keine zusätzliche Runtime-Abhängigkeit. Build reproduzierbar; ggf. Lockfile für Dev-Dependencies. Nativer require externer App muss dynamisch bleiben (ggf. native Loader-Brücke, je nach Bundler und Node Lab prüfen). `__dirname` der Auslieferungsdatei und Datenbasis explizit prüfen; Quellen- und Bundle-Basis unterscheiden sich nicht unbeabsichtigt.

### Build-Abnahme
| ID | Kriterium |
|---|---|
| B-01 | Einzelne ausführbare JS-Datei |
| B-02 | Node 18+ kompatibel |
| B-03 | Keine zusätzlichen Produktionspakete oder Quellen-Dateien |
| B-04 | Frontend eingebettet, Router per DI |
| B-05 | Externes bundle.js zur Laufzeit laden |
| B-06 | Native require.resolve/cache-Löschung funktioniert |
| B-07 | Datenbasis und PANEL_DATA korrekt, auch bei anderer CWD |
| B-08 | Bisherige Hilfsfunktions-Exporte im Bundle |
| B-09 | __PANEL_NO_START__ funktioniert |

## MIG-14 – Abschließende Verifikation
- Bestehende Suite gegen modularen Einstieg ausführen; Build erstellen; gleiche Verhaltenstests gegen Bundle ausführen. Bundle in temporären Ordner kopieren, ohne Quellen oder node_modules (zusätzliche Produktionsabhängigkeit erkennen). Ergebnisse und Befehle dokumentieren.
- Bei fehlender Abdeckung gezielte Regressionstests ergänzen: native Modul-Ladung/Cache bei Update, Neustart und Rollback; Config/PANEL_DATA, abweichende CWD, State-Neuladen, Lock-Grenzen, Router/HTML und UI. Keine Änderung des bestehenden Sollverhaltens ohne Auftrag.
- Importgraph prüfen; keine Zyklus-/Layer-Verletzung oder direkte Backend-Map-Exporte. Quell- und Bundle-Test-Guard, vier Testfunktionen, HTTP-Vertrag und App-Vertrag prüfen. Build zweimal aus gleicher Quelle reproduzieren (oder begründete nichtdeterministische Metadaten dokumentieren).
- Praktischer Node-Lab-Test (durch Nutzer auf iPad): Einzeldatei starten, integrierten Browser öffnen, vertrauenswürdige Test-App anbinden, Start/Stop/Restart, Release-Suche/Update, absichtlich fehlerhaftes Test-Release und Rollback, Neustart/State, getrennte App-Daten. Keine echten Nutzerdaten für Fehlertests. Node Lab darf nicht als geprüft markiert werden, solange dieser Test aussteht.

## Abnahmekriterien für Phase 1
| ID | Kriterium |
|---|---|
| AK-01 | Bestehende Funktionen migriert; alle benannten Funktionen zugeordnet. |
| AK-02 | Bestehende Tests gegen modularen Quellcode bestehen. |
| AK-03 | HTTP-API kompatibel. |
| AK-04 | App-Daten weiterhin nutzbar bzw. bei geänderter Betriebsstruktur gesicherter/dokumentierter Übergang; keine unautorisierte Löschung. |
| AK-05 | Keine unerwünschten zyklischen Modulimporte. |
| AK-06 | Eindeutige Eigentümer zentraler Zustände. |
| AK-07 | Build reproduzierbar, B-01 bis B-09 erfüllt. |
| AK-08 | Bundle besteht separate Verhaltenstests (AE-10). |
| AK-09 | Praktische Ausführung in Node Lab bestätigt (manueller Test). |
| AK-10 | Keine unbeabsichtigten funktionalen Änderungen; alte Root-panel.js entfällt. |

## Checkliste (initial, keine Umsetzung durchgeführt)
- [x] MIG-00 Ausgangszustand
- [x] MIG-01 Config / Shared / Utils
- [x] MIG-02 Infrastruktur
- [x] MIG-03 Persistenz
- [x] MIG-04 GitHub
- [x] MIG-05 Verträge (bestehende Prüfungen)
- [x] MIG-06 Runtime
- [x] MIG-07 Actions
- [x] MIG-08 Services
- [x] MIG-09 Versions
- [x] MIG-10 Repositories
- [x] MIG-11 API
- [x] MIG-12 Frontend
- [x] MIG-13 Einstieg / Build / CI
- [ ] MIG-14 Verifikation (automatische Prüfungen erledigt; praktischer iPad-Test AK-09 offen)

## Dokumentation und offene technische Punkte
Pro MIG-Abschnitt kurzer Eintrag in `migration-log.md` (Datum, MIG-ID, Änderungen, Testergebnis, Abweichungen, offene Punkte, nächster Schritt). Dokumente bei bestätigten Änderungen aktualisieren; keine rückwirkende Änderung von AE ohne Nutzerentscheidung. Noch offen: konkrete Build-Technologie, exakte Betriebsstruktur und Datenbasis, iPad-Verifikation. Weitere Anforderungen, neue Verträge und bekannte Risiken sind nicht Teil dieses Auftrags. Dieser Plan ist statisch ausgearbeitet, keine Tests oder Repository-Änderungen wurden durchgeführt.
