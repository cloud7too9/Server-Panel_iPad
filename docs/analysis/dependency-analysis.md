# Statische Abhängigkeitsanalyse – panel.js

Basis: Referenzcommit `e8e219d93d2fdbac1b09607fc2a9145f25e65ce7`, 1.350 Zeilen. Quelle: [panel.js](https://github.com/cloud7too9/Server-Panel_iPad/blob/e8e219d93d2fdbac1b09607fc2a9145f25e65ce7/panel.js). Keine dynamische Verifikation. Funktionsabhängigkeiten sind direkte Aufrufe einschließlich Aufrufen in lexikalisch enthaltenen anonymen Callbacks; indirekte Aufrufe über weitere benannte Funktionen werden nicht erneut aufgeführt. Technische Abhängigkeiten konzentrieren sich auf relevante Node-/Browser-APIs und Zustände, nicht sämtliche JS-Sprachkonstrukte.

## Quellbereiche
| Zeilen (ca.) | Inhalt |
|---|---|
| 25–31 | Node-Importe |
| 35–57 | Konfiguration, globales Host-Flag |
| 61–126 | Hilfsfunktionen |
| 130–143 | Logging |
| 147–201 | State, Pfade, Repo-Identität |
| 204–368 | GitHub, Installation, Cleanup |
| 372–557 | Runtime, HTTP, Lifecycle, Versionswechsel |
| 561–692 | Queue, Aktionen, automatische Updates |
| 696–885 | Presenter, API, Sicherheit, Handler |
| 889–1303 | HTML, CSS, Browser-JS |
| 1306–1350 | Einstieg, Test-Guard, Exporte |

## Technische Abhängigkeiten
`http` (HTTP-Server, Requests), `https` (Requests), `fs` (Storage, Installation, Runtime, Entfernen), `path` (Pfade), `os` (LAN), `net` (Host-Prüfung), `crypto` (SHA-256). Keine npm-Laufzeitpakete. Native CommonJS-Ladung `require(file)`, `require.resolve`, `require.cache`; `process`, `global`, `Buffer`, `URL`, `Promise`, `Map`, Timer, JSON. `fetch` nur im Browser; Node-HTTP verwendet bewusst http/https wegen Node Lab.

## Konfiguration und gemeinsame Zustände
| Symbol | Leser/Schreiber im Ist-Code | Zieleigentümer |
|---|---|---|
| `state` | loadState (W, Neuzuweisung), saveState/findApp/install/autoCheck/main (R), addApp (W), panelRoute (R/W); weitere Mutationen von App-Referenzen in withApp/checkApp/switchTo/updateApp/rollbackApp/autoCheck und API | storage/state |
| `running` | startApp (R/W), stopApp (R/W), view (R) | runtime/registry |
| `logs` | addLog (R/W), panelRoute (R/W) | logging/logger |
| `queues` | exclusive (R/W) | core/actions/queue |
| `busy` | exclusive (W), view (R) | core/actions/queue |
| `global.__IPAD_HOST__` | top-level W, externe Bundles R | Einstieg/Runtime-Initialisierung |
| `global.__PANEL_NO_START__` | top-level R, Tests W | Einstieg |
| `FRONTEND` | panelRoute (R) | Browser-Build; injiziert |

Konstanten: `PANEL` (name/server-panel, version/0.1.0); `PANEL_PORT` (3000); `PANEL_BIND` (127.0.0.1); `PANEL_HOSTS` (Liste optionaler Hosts); `DATA_DIR` (PANEL_DATA oder panel-data neben bisheriger Datei); `STATE_FILE`; `CHECK_MINUTES` (30, 0 deaktiviert); `GITHUB_API` (https://api.github.com, Mock-Override); `MAX_BODY` (1 MiB); `MAX_DOWNLOAD` (20 MiB); `LOG_LINES` (300); `REQUIRED_ASSETS`. Storage darf `state` nicht direkt exportieren, weil loadState die Referenz ersetzt. Mutierbare App-Objekte bewusst erhalten (AE-03).

## Backend-Funktionen
Alle benannten Backend-Funktionen und die Klasse sind nach Zielbereich erfasst. `–` bedeutet keine eigene direkte interne Funktionsabhängigkeit. Aufruf eines übergebenen Callbacks ist separat gekennzeichnet.

| Funktion | Direkte interne Abhängigkeiten | Zustand/Konfiguration/Technik |
|---|---|---|
| `PanelError` | – | Error, status |
| `errText` | – | Error/String |
| `clock` | – | Date/String |
| `sha256` | – | crypto |
| `withTimeout` | – | Promise.race, Timer |
| `parseVersion` | – | RegExp |
| `isNewer` | parseVersion | keine State-Abhängigkeit |
| `lanAddresses` | – | os.networkInterfaces |
| `writeAtomic` | – | fs: open/write/fsync/close/rename |
| `addLog` | clock | logs R/W, LOG_LINES, console |
| `panelLog` | addLog | indirekt logs |
| `loadState` | panelLog, errText | state W, DATA_DIR, STATE_FILE, fs/path/JSON |
| `saveState` | writeAtomic | state R, STATE_FILE, JSON |
| `findApp` | – | state R |
| `appDir` | – | DATA_DIR/path |
| `parseRepo` | PanelError | String/RegExp |
| `repoId` | – | String/RegExp |
| `httpGet` | httpGet (rekursiv) | PANEL.version, MAX_DOWNLOAD, http/https, URL, Buffer, Timeout |
| `githubApi` | httpGet, PanelError, errText, clock | GITHUB_API, JSON, Rate-Limit-Header |
| `latestRelease` | githubApi, PanelError | REQUIRED_ASSETS, app.repo/channel R |
| `noReleaseText` | – | REQUIRED_ASSETS, app.channel R |
| `downloadAsset` | httpGet, PanelError, errText | Buffer |
| `install` | addLog, downloadAsset, sha256, PanelError | state R (Portprüfung), PANEL_PORT, DATA_DIR, app/rel R, fs/path/process/JSON/Date |
| `cleanupVersions` | appDir | DATA_DIR, app.current/previous R, fs/path |
| `readBody` | Callback done | MAX_BODY, HTTP-Stream, Buffer, 413 |
| `send` | – | HTTP-Response, Buffer, Uint8Array, JSON |
| `appHandler` | readBody, withTimeout, send, addLog, errText | mod.handle, URL, Promise |
| `listen` | – | HTTP-Server, Promise, 0.0.0.0 |
| `closeServer` | – | HTTP-Server, Timer, closeAllConnections falls vorhanden |
| `forgetModule` | – | require.resolve/cache |
| `callStop` | addLog, withTimeout, errText | mod.stop optional, Promise |
| `startApp` | PanelError, forgetModule, errText, appDir, addLog, withTimeout, callStop, appHandler, listen | running R/W, DATA_DIR, app.current, require, fs/path/http, mod.init |
| `stopApp` | closeServer, callStop, forgetModule, addLog | running R/W |
| `switchTo` | stopApp, saveState, startApp, addLog, errText, PanelError, cleanupVersions | App-Referenz W, DATA_DIR, fs/path |
| `exclusive` | Callback fn | queues/busy R/W, Promise |
| `withApp` | exclusive, findApp, PanelError, saveState, errText, Callback fn | App-Fehlerfeld W |
| `checkApp` | latestRelease, saveState | app.lastCheck/latest W, Date |
| `addApp` | parseRepo, repoId, findApp, PanelError, exclusive, latestRelease, noReleaseText, install, saveState, addLog, startApp, errText | state.apps W, neues App-Objekt, Date |
| `updateApp` | checkApp, PanelError, noReleaseText, isNewer, switchTo, install | app.skipVersion/skipReason W |
| `rollbackApp` | PanelError, switchTo | app.current/previous R, skipVersion/skipReason W |
| `autoCheck` | withApp, checkApp, isNewer, addLog, switchTo, install, errText, saveState | state.apps R (slice), App-Felder W |
| `view` | isNewer, lokaler Helper inst | running/busy R, App-Felder R |
| `json` | – | JSON |
| `hostAllowed` | – | net.isIP, PANEL_HOSTS |
| `parseJsonBody` | PanelError | JSON/Buffer |
| `panelRoute` | json, lanAddresses, view, parseJsonBody, addApp, findApp, PanelError, addLog, saveState, withApp, stopApp, appDir, panelLog, startApp, checkApp, noReleaseText, isNewer, updateApp, rollbackApp | state R/W, logs R/W, FRONTEND, config (PANEL, PANEL_PORT/BIND, CHECK_MINUTES), fs/process |
| `panelHandler` | hostAllowed, send, readBody, panelRoute, PanelError, panelLog, json, errText | URL, HTTP |
| `main` | loadState, panelLog, panelHandler, errText, lanAddresses, withApp, startApp, addLog, autoCheck | state R, http/process/Promise/Timer, config |

Top-Level: require der sieben Node-Module; Konfiguration; Host-Flag; State/Maps; Frontend-String; `if (!global.__PANEL_NO_START__) main()`; Exporte parseRepo, repoId, isNewer, hostAllowed. Native require darf nicht mit dem internen Bundler-Loader verwechselt werden.

## Mutations- und Ausführungsregeln
- `loadState`: bei ENOENT nicht starten mit neuem fehlerhaften Zustand; bei beschädigtem JSON umbenennen, zurücksetzen, loggen. saveState synchron/atomar.
- `install`: Download bundle → SHA → host; Prüfsumme, JSON, Port, Node prüfen; Pfad aus Tag; tmp-Verzeichnis schreiben/umbenennen; Installationsobjekt zurückgeben. Keine Registrierung und kein Start.
- `startApp`: wenn Registry bereits gesetzt, return; ohne current 409; Cache löschen/require, Modulprüfung, Datenverzeichnis, init, Server listen, Registry setzen; Fehlerpfade aufräumen. stop entfernt Registry zuerst.
- `switchTo`: alte Version/previous sichern → stop → current/previous setzen → save → falls wantRunning start. Bei Startfehler mit old Zustand zurücksetzen, bei fresh skip setzen und neue Version entfernen, save, alten Start versuchen; Fehler werfen. Erfolgreich cleanup und log. Ist-Verhalten bei beiden Startfehlern siehe Risiko R-15.
- `withApp`: App innerhalb Queue suchen, Callback, Fehlerfeld null oder Fehlermeldung; save nur falls noch vorhanden. `exclusive` schaltet busy und fängt Queue-Vorgängerfehler ab. Keine verschachtelten Locks.
- `addApp`: Adresse/ID und doppelte ID vor/in Queue prüfen; Release installieren, registrieren und speichern, start; bei Startfehler installiert lassen, wantRunning=false, error setzen und speichern; Rückgabe mit Meldung, nicht pauschal HTTP 500.
- `checkApp` setzt lastCheck vor Netzwerkaufruf. `updateApp` prüft Version, installiert, wechselt, löscht skip. `rollbackApp` wechselt zu previous und markiert verlassene Version als skip. `autoCheck` iteriert Snapshot der Liste, wartet je App auf withApp, prüft Auto-Update/Version/skip; Fehlerbehandlung bewahren.
- PATCH ist im Ist-Code nicht gesperrt; Channelwechsel setzt latest/skip zurück; Auto-Update bool strikt true. DELETE via withApp: stop, Liste filtern, save, Verzeichnis entfernen, Logs löschen, loggen. Start/Stop/Restart setzen wantRunning über API-Callback.

## Frontend
HTML/CSS und Browser-JavaScript in `FRONTEND` (String.raw), IIFE; kein direkter Backend-Zustandszugriff. UI-State: apps, panel, sigs (Render-Signaturen), openLogs, pending, timer, pollError; `toast.t` Benachrichtigungstimer; `LABELS` Aktionsbeschriftungen. Backend-State ist unabhängig.

| Funktion/Ereignis | Direkte interne Abhängigkeiten | Weitere Abhängigkeiten |
|---|---|---|
| `$` | – | document.getElementById |
| `api` | – | fetch, AbortController, Timer, JSON |
| `h` | – | DOM, Event-Handler |
| `toast` | $ | toast.t, DOM, Timer |
| `setConnected` | $ | DOM |
| `when` | lokaler pad | Date |
| `appUrl` | – | location |
| `loadPanel` | api, $ | state.panel |
| `refresh` | api, setConnected, loadPanel, render, refreshLogs, toast, refresh (Timer) | state.timer/apps/panel/pollError |
| `refreshLogs` | api, $ | state.openLogs, DOM, Promise.all |
| `act` | render, api, toast, refresh | state.pending/openLogs, LABELS, confirm, Timer |
| `patch` | api, toast, refresh, optionaler Callback | PATCH |
| `render` | $, renderApp | state.apps/sigs/pending/panel, DOM |
| `renderApp` | h, appUrl, patch, act, refreshLogs, when | lokaler Button-Helper b, state.pending/panel/openLogs, location, DOM |
| Formular-submit | $, api, toast, refresh | Button disabled/Text, input.value, channel, checked |
| Panel-Log-toggle | $, refreshLogs | state.openLogs |
| Einstieg | loadPanel, refresh, DOM-Ereignisse | IIFE |

Zyklus bei naiver Dateiaufteilung: refresh → render → renderApp → (Event) act/patch → render/refresh. Controller übergibt render/refresh an Fabriken, Event-Handler an renderApp. Kein zyklischer Import nötig. CSS, IDs, Formular, Logs, Polling-Intervalle und API-Fehlerbehandlung bewahren.

## HTTP-Vertrag (Ist)
| Methode / Pfad | Erfolg / Inhalt |
|---|---|
| GET `/`, `/index.html` | 200 HTML, no-store |
| GET `/api/panel` | 200 `{name,version,node,port,nurDiesesGeraet,lan,pruefMinuten}` |
| GET `/api/apps` | 200 `{apps: AppView[]}` |
| GET `/api/log` | 200 `{lines:string[]}` |
| POST `/api/apps` | 201 `{app:AppView,message}`; Body repo/channel/autoUpdate |
| PATCH `/api/apps/:id` | 200 `{app,message:'Gespeichert'}`; channel/autoUpdate |
| DELETE `/api/apps/:id` | 200 `{message:'Entfernt'}` |
| GET `/api/apps/:id/log` | 200 `{lines:string[]}` |
| POST `/api/apps/:id/start` | 200 `{app,message}`; Start |
| POST `/api/apps/:id/stop` | 200 `{app,message}`; Stop |
| POST `/api/apps/:id/restart` | 200 `{app,message}`; Stop/Start |
| POST `/api/apps/:id/check` | 200 `{app,message}`; checkError separat |
| POST `/api/apps/:id/update` | 200 `{app,message}` |
| POST `/api/apps/:id/rollback` | 200 `{app,message}` |

AppView-Felder: `id, repo, name, channel, autoUpdate, wantRunning, running, busy, current, previous, latest, updateAvailable, skipVersion, skipReason, lastCheck, error, checkError`. current/previous: `version,tag,prerelease,name,commit,port,installedAt` oder null. latest: `version,tag,prerelease,publishedAt,url` oder null. Keine internen Pfade oder Asset-URL-Map. JSON-Antworten Content-Type application/json; charset=utf-8, Cache-Control no-store. Fehler `{error: message}` mit PanelError.status, sonst 500; Host abgelehnt 403 text/plain, Body zu groß 413, falscher Content-Type 415, ungültiges JSON 400, unbekannter Pfad/App 404, Methodenfehler 405. Nicht-GET muss JSON Content-Type haben, leere Body-Bytes dann `{}`; Arrays/primitive JSON abweisen. Host-Prüfung vor Body-Lesen. Erlaubt IPs, localhost, Namen ohne Punkt, bestimmte lokale Suffixe und PANEL_HOSTS. Diese Regeln sind Ist-Verhalten, nicht vollständiger Sicherheitsnachweis.

## Zielabhängigkeiten (Modul-Imports)
| Modul | Erlaubte interne Abhängigkeiten |
|---|---|
| Repositories | Versions, Services, Actions, GitHub, Storage, Filesystem, Logging, Utils |
| Versions | Services, Contracts, Actions, GitHub, Storage, Filesystem, Logging, Utils, Config, Shared |
| Services | Runtime, Storage, Logging, Contracts, Utils, Config |
| Contracts | Utils, Shared |
| Actions | Storage, Utils |
| Runtime | Network, Logging, Utils |
| GitHub | Network, Config, Utils, Shared |
| Storage | Filesystem, Logging, Config, Utils |
| Logging | Config, Utils |
| Network | Config |
| Filesystem | keine fachlichen Module |
| Utils / Shared / Config | keine fachlichen Module |
| API | Repositories, Versions, Services, Actions, Storage, Logging, Network, Config, Utils |
| main | alle nötigen Module, Build-Adapter |

Dateiinterne und Node-Standardimporte siehe Migrationsplan. Config/Storage-Pfadfunktionen dürfen für AE-11 präzisiert werden. Der Graph beschreibt den Zielentwurf, nicht bereits existierende Importbeziehungen der Einzeldatei.
