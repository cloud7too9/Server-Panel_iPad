# Migrationslog – Phase 1

Ein Eintrag pro Abschnitt des Migrationsplans (`migration-plan-v1.md`). Testbefehle und Ergebnisse sind die tatsächlich ausgeführten.

Testumgebung für alle Abschnitte: Linux-Container, Node 22.23.5 (`node`) und Node 18.20.8 (`node18`, aus dem npm-Paket `node-linux-x64@18.20.8`). Die Ausführung in Node.js Lab auf dem iPad ist nicht Teil dieser Tests (siehe MIG-14).

## MIG-00 – Ausgangszustand sichern (11.12.2026)

**Referenzstand:** Branch `claude/bold-mayer-8gupgw`, HEAD `e8e219d93d2fdbac1b09607fc2a9145f25e65ce7` = `main` = Referenzcommit der Planung. Arbeitsbaum sauber, keine fremden Änderungen. `panel.js` Blob `e5dd37d93c0652737a88aac5bece48f5af6739df` (1.350 Zeilen) wie in der Repository-Analyse.

**Arbeitsbranch:** `claude/bold-mayer-8gupgw` statt des empfohlenen `refactor/modular-architecture`. Die Cloud-Sitzung, in der die Migration läuft, schreibt diesen Branch vor. `main` bleibt unverändert.

**Projektdateien:** `package.json` mit `start` (`node panel.js`) und `test` (`node --test`), keine Abhängigkeiten, `engines.node >=18`. CI `.github/workflows/test.yml`: Node 18, `node --test`.

**Baseline-Tests (vor jeder Änderung):**

| Befehl | Ergebnis |
|---|---|
| `npm test` (Node 22) | 15/15 bestanden |
| `node18 --test` | 15/15 bestanden |

Die 15 Tests sind ein Testlauf `Server-Panel` mit 14 Teiltests in `test/panel.test.js`: Oberfläche, Host-/CSRF-Schutz, unbekanntes Repo/kein Release/ungültige Eingabe, falsche Prüfsumme, Anbinden und Start, doppelter Port, Update mit Datenerhalt, Vorabversionen, kaputtes Update mit Weiterlaufen der alten Version, Rollback mit Aufräumen, Stop/Start/Neustart mit Protokoll, GitHub-Limit, Neustart des Panels mit Auto-Update, Entfernen samt Daten.

**Abweichung von der Analyse:** Laut `repository-analysis.md` testen Hilfsfunktions-Tests mit `__PANEL_NO_START__` die Exporte. Solche Tests gab es nicht; kein Test lud `panel.js` mit `__PANEL_NO_START__`. Ergänzt: `test/exports.test.js` prüft die vier Exporte `parseRepo`, `repoId`, `isNewer`, `hostAllowed` (einschließlich `PANEL_HOSTS`), das Setzen von `global.__IPAD_HOST__` beim Laden und dass ohne Start kein Datenordner entsteht. Die Erwartungswerte sind das Verhalten des Referenzstands; der Test lief gegen die unveränderte `panel.js`:

| Befehl | Ergebnis |
|---|---|
| `npm test` (Node 22) | 20/20 bestanden |
| `node18 --test` | 20/20 bestanden |

**Build-Spike** (isoliert im Arbeitsverzeichnis außerhalb des Repos, nicht Teil der Migration): esbuild 0.28.2, `platform: node`, `format: cjs`, `target: node18`. Kleines Projekt mit Einstieg, Modul-Lader und Startkontext-Modul; das Startkontext-Modul ersetzt ein esbuild-Plugin (`onLoad`) beim Build durch eine Fassung mit eingebettetem HTML. Bundle in einen leeren temporären Ordner kopiert und mit Node 18 aus dem Arbeitsverzeichnis `/` gestartet:

- `require(file)` mit Variablenpfad bleibt der native `require` der Bundle-Datei; externe Datei geladen.
- `delete require.cache[require.resolve(file)]` wirkt: nach Änderung der Datei liefert erneutes Laden ohne Löschen den alten Stand, nach dem Löschen den neuen. Fehlende Datei wird toleriert.
- `global.__IPAD_HOST__` ist in der geladenen Datei gesetzt.
- `__dirname` ist im Bundle der Ordner der Bundle-Datei, unabhängig vom Arbeitsverzeichnis.
- Eingebettetes HTML kommt aus dem ersetzten Modul, keine Quelldatei nötig.
- Mit `__PANEL_NO_START__` startet nichts, `module.exports` des Einstiegs ist der Export des Bundles.
- esbuild gab keine Warnungen aus.

**Entscheidung Bundler:** esbuild, exakt gepinnt als einzige Entwicklungsabhängigkeit (mit `package-lock.json`). Gründe: lässt bei Node-/CommonJS-Ausgabe den nativen `require`, `require.resolve` und `require.cache` unangetastet (Spike), bündelt auch das Browser-JavaScript, deterministische Ausgabe, JS-API mit Plugins zum Ersetzen des Startkontexts, Node-18-Ziel, wird im Branch `aufgabenliste` bereits für die Beispiel-App benutzt. Keine Laufzeitabhängigkeit: `dist/panel.js` enthält nichts aus esbuild. Verworfen: webpack/rollup (mehr Konfiguration und Pakete; webpack ersetzt `require` durch eigenen Lader), eigene Verkettung (Eigenentwicklung eines Bundlers).

**Entscheidung Betriebsstruktur (AE-11):** Die bisherige Struktur bleibt: `panel-data/state.json`, `panel-data/apps/<id>/data/`, `panel-data/apps/<id>/versions/<tag>/`, `dir` im Zustand relativ zum Datenordner. Basisordner ist der Ordner der gestarteten Datei: beim Bundle der Ordner von `panel.js` (wie bisher), bei den Quellen der Projektordner (wie bisher beim Start von `panel.js` aus dem Repo). `PANEL_DATA` überschreibt wie bisher. Gründe: Vorhandene Installationen auf dem iPad laufen ohne Datenmigration weiter, wenn die neue `panel.js` die alte ersetzt; keine Gefahr von Datenverlust. AE-11 erlaubt eine neue Struktur, verlangt sie aber nicht. Die Pfade werden in `backend/infrastructure/storage/paths.js` bzw. `backend/config.js` zentralisiert.

**Blocker:** keine.

**Nächster Schritt:** MIG-01.

## MIG-01 – Konfiguration und gemeinsame Grundlagen (11.12.2026)

**Neue Dateien:** `backend/config.js`, `backend/start-context.js`, `backend/utils/errors.js` (PanelError, errText), `backend/utils/time.js` (clock), `backend/utils/timeout.js` (withTimeout), `shared/contracts/constants.js` (REQUIRED_ASSETS), `shared/contracts/types.js` (JSDoc aller gemeinsamen Typen aus `module-interfaces-v1.md`, keine Laufzeitexporte). Tests: `test/unit/config.test.js`, `test/unit/utils.test.js`.

**Geändert:** `panel.js` holt Konfiguration, Konstante und die drei Hilfsfunktionen per `require` aus den neuen Dateien (Übergang). `global.__IPAD_HOST__` bleibt im Einstieg.

**Verhalten:** unverändert. Code der Funktionen wörtlich übernommen. Einzige inhaltliche Umstellung: Der Standard-Datenordner leitet sich nicht mehr aus `__dirname` von `panel.js` ab, sondern aus `baseDir` in `backend/start-context.js` (Projektordner). Für den Start aus dem Repo ist das derselbe Ordner wie bisher. Das Bundle ersetzt diese Datei (MIG-13), damit dort der Ordner der Bundle-Datei gilt (MR-02).

**Abweichung:** `start-context.js` ist eine technisch notwendige neue Datei (N), die der Plan nicht namentlich nennt. Sie ist der im Plan vorgesehene Build-Adapter und bekommt in MIG-12/13 zusätzlich die Bereitstellung des HTML.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 28/28 bestanden |
| `node18 --test` | 28/28 bestanden |

Neue Tests prüfen Standardwerte, alle Umgebungsvariablen, den Datenordner bei Start aus anderem Arbeitsverzeichnis, relativen `PANEL_DATA` (gilt wie bisher ab Arbeitsverzeichnis), PanelError/errText, clock und withTimeout.

**Offene Punkte:** keine. **Nächster Schritt:** MIG-02.

## MIG-02 – Grundlegende Infrastruktur (11.12.2026)

**Neue Dateien:** `backend/infrastructure/logging/logger.js` (addLog, panelLog, getLogs, clearLogs; private `logs`-Map), `backend/infrastructure/filesystem/atomic.js` (writeAtomic), `backend/infrastructure/filesystem/versions.js` (writeVersion, removeDirectory, listDirectories), `backend/infrastructure/network/http-client.js` (httpGet), `backend/infrastructure/network/http-helpers.js` (readBody, send), `backend/infrastructure/network/addresses.js` (lanAddresses). Test: `test/unit/infrastructure.test.js`.

**Geändert:** `panel.js` nutzt die Module. Direkte Zugriffe ersetzt: `logs.get(...) || []` → `getLogs`, `logs.delete` → `clearLogs`, die Schreibfolge in `install` → `writeVersion(dir, { 'bundle.js', 'host.json' })`, `readdirSync`/`rmSync` in `cleanupVersions`, `switchTo` und DELETE → `listDirectories`/`removeDirectory`. Nicht mehr benötigte Importe (`https`, `os`) entfernt.

**Verhalten:** unverändert. `writeVersion` behält die Reihenfolge tmp löschen → tmp anlegen → Dateien in Reihenfolge schreiben → Ziel löschen → umbenennen, bei Fehler tmp löschen. `getLogs` liefert eine Kopie statt der internen Liste (gleicher JSON-Inhalt in der API).

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 34/34 bestanden |
| `node18 --test` | 34/34 bestanden |

Neu geprüft: Protokollformat und Konsolenausgabe, 300-Zeilen-Grenze, writeAtomic ohne Restdatei, writeVersion inkl. Aufräumen bei Fehler, httpGet mit User-Agent, Weitergabe der Header über Weiterleitungen, 5 erlaubte / 6 abgelehnte Weiterleitungen, 20-MB-Grenze, ungültige/nicht unterstützte Adresse, readBody mit 413 über 1 MB, send mit Objekt/Buffer/leerem Body. Nicht geprüft: 30-s-Socket-Timeout von httpGet (Code unverändert übernommen, Test wäre zu langsam).

**Offene Punkte:** keine. **Nächster Schritt:** MIG-03.

## MIG-03 – Persistenz (11.12.2026)

**Neue Dateien:** `backend/infrastructure/storage/state.js` (loadState, saveState, getApps, findApp, registerApp, unregisterApp; privater `state`), `backend/infrastructure/storage/paths.js` (appDir, appDataDir, versionsDir, versionRelDir, resolveDataPath). Test: `test/unit/storage.test.js`.

**Geändert:** `panel.js` greift nicht mehr direkt auf `state` zu: `state.apps.push` → `registerApp`, `state.apps.slice()`/`.map`/`.filter` → `getApps()`, Filter beim Entfernen → `unregisterApp`. Alle Pfade im Datenordner kommen aus `paths.js` (vorher an vier Stellen mit `DATA_DIR` zusammengesetzt).

**Verhalten:** unverändert. `unregisterApp(id)` entfernt wie bisher genau das Objekt, das `findApp(id)` liefert. Speichern bleibt an den bisherigen Stellen; register/unregister speichern nicht selbst. Beschädigte Datei wird wie bisher als `state.json.kaputt-<Zeit>` gesichert und protokolliert.

**Betriebsstruktur:** wie in MIG-00 entschieden unverändert. `paths.js` beschreibt sie im Kopfkommentar. Keine Datenmigration nötig.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 40/40 bestanden |
| `node18 --test` | 40/40 bestanden |

Neu geprüft: Start ohne Datei, gemeinsame Referenzen und Kopie der Liste, Speicherformat, Neuladen von Platte, unbekannte Felder bleiben erhalten, drei Arten beschädigter Datei (Syntax, `apps` kein Array, `null`) mit Sicherung und Protokoll, andere Lesefehler werden weitergereicht, Pfadfunktionen.

**Offene Punkte:** keine. **Nächster Schritt:** MIG-04.

## MIG-04 – GitHub-Kommunikation (11.12.2026)

**Neue Dateien:** `backend/infrastructure/git/github-client.js` (githubApi, downloadAsset), `backend/infrastructure/git/releases.js` (latestRelease). Test: `test/unit/github.test.js`.

**Geändert:** `panel.js` holt `downloadAsset` und `latestRelease` aus den Modulen; `githubApi`, `httpGet`, `clock` und `GITHUB_API` braucht es nicht mehr. `noReleaseText` bleibt bis MIG-09 in `panel.js` (Zielort laut Plan: `versions/updater.js`).

**Verhalten:** unverändert, Code wörtlich übernommen. Kein Zustand, keine Mutation der App, keine Installation, keine Anmeldung/Tokens.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 45/45 bestanden |
| `node18 --test` | 45/45 bestanden |

Neu geprüft gegen nachgebauten Server: Auswahl des ersten passenden Releases (Entwurf übersprungen, Vorabversion nur im Kanal `vorab`, unvollständige Assets übersprungen, fremde Assets ignoriert), Tag ohne `v`, fehlende Metadaten → `null`, kein Treffer → `null`, Nicht-Array → 502, API-Header, ungültiges JSON → 502, 404-Text, Rate-Limit 403/429 mit und ohne Reset-Zeit → 429, sonstige Status → 502, nicht erreichbar → 502, Download mit Weiterleitung, Download-Status und -Netzfehler → 502.

**Offene Punkte:** keine. **Nächster Schritt:** MIG-05.

## MIG-05 – Vertragsprüfung (11.12.2026)

**Neue Dateien:** `backend/modules/contracts/checksum.js` (validateChecksum; sha256 privat), `backend/modules/contracts/manifest.js` (parseManifest, validateManifest), `backend/modules/contracts/app-contract.js` (validateAppModule, getRequiredAssets). Test: `test/unit/contracts.test.js`.

**Geändert:** `install` in `panel.js` ruft validateChecksum → parseManifest → validateManifest mit Prüfkontext `{ appId, panelPort, nodeMajor, occupiedPorts }` auf (AE-05). `occupiedPorts` wird aus `getApps()` gebildet: alle Apps mit installierter Version, in Listenreihenfolge, mit Port, ID und Name der Version. Der Validator schließt die eigene ID aus und meldet die erste andere App mit dem Port, wie bisher. `startApp` ruft validateAppModule und löscht bei Fehler wie bisher den Modul-Cache.

**Verhalten:** unverändert. Reihenfolge Prüfsumme → JSON → Port gültig → Panel-Port → Port anderer App → Node-Version erhalten, ebenso Status (422/409/500) und Texte. Keine strengere Prüfung: `host.json` mit `null` führt wie bisher zu einem TypeError (500), `minNode` ohne Zahl wird wie bisher ignoriert.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 52/52 bestanden |
| `node18 --test` | 52/52 bestanden |

Neu geprüft: gültige/ungültige Prüfsummen (Großschreibung, Whitespace, leer), JSON-Fehler, Portgrenzen und Typen, Panel-Port, belegter Port mit Name der ersten anderen App, eigener Port erlaubt, minNode als Zahl/Text/fehlend, Reihenfolge der Prüfungen, Modulvertrag mit fehlenden/falschen Funktionen, Pflicht-Assets als Kopie. Die Integration in `install`/`startApp` decken die Verhaltenstests ab (falsche Prüfsumme, doppelter Port).

**Offene Punkte:** keine. **Nächster Schritt:** MIG-06.

## MIG-06 – Laufzeitinfrastruktur (11.12.2026)

**Neue Dateien:** `backend/infrastructure/runtime/registry.js` (isRunning, getRunning, registerRunning, unregisterRunning; private `running`-Map), `module-loader.js` (loadModule, forgetModule), `server.js` (createServer, listen, closeServer), `app-handler.js` (appHandler). Test: `test/unit/runtime.test.js`.

**Geändert:** `startApp`, `stopApp` und `view` in `panel.js` nutzen die Registry statt der Map, `startApp` lädt über `loadModule` und erzeugt den App-Server über `createServer`. Der Panel-Server in `main` bleibt bis MIG-13 unverändert (eigene Bind-Adresse).

**Verhalten:** unverändert. App-Server auf 0.0.0.0, handle() mit 30 s, closeServer mit 3 s und `closeAllConnections`, Cache-Löschen über `require.resolve`. Einziger technischer Unterschied: Der native `require` der App kommt jetzt aus `module-loader.js` statt aus `panel.js`, damit ist `module.parent` der geladenen App ein anderes Modul. Apps nach Vertrag nutzen das nicht; im Bundle gibt es ohnehin nur ein Modul.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 56/56 bestanden |
| `node18 --test` | 56/56 bestanden |

Neu geprüft: Registry, Laden einer externen Datei, Cache bleibt bis `forgetModule`, danach neuer Stand, Laden über Symlink, fehlende Datei, Server auf 0.0.0.0, EADDRINUSE ohne hängenden Listener, closeServer, appHandler mit Methode/Pfad/Query/Headern/Body als Buffer, Objekt-/Buffer-/Promise-Antworten, 500 mit Protokolleintrag bei Fehler bzw. ungültiger Antwort, 413. Nicht geprüft: 30-s-Timeout von handle() (Code unverändert übernommen, Test wäre zu langsam).

**Beobachtung beim Testen:** Wird eine geladene Datei gelöscht, meldet Nodes Pfadcache beim erneuten `require` je nach Fall ENOENT statt MODULE_NOT_FOUND. Das ist Node-Verhalten und war vorher genauso; der Test prüft nur, dass ein Fehler kommt.

**Offene Punkte:** keine. **Nächster Schritt:** MIG-07.

## MIG-07 – Aktionskoordination (11.12.2026)

**Neue Dateien:** `backend/core/actions/queue.js` (exclusive, getBusy; private `queues` und `busy`), `backend/core/actions/execute.js` (withApp). Test: `test/unit/actions.test.js`.

**Geändert:** `panel.js` nutzt die Module; `view` liest den Busy-Text über `getBusy` statt über die Map.

**Verhalten:** unverändert, Code wörtlich übernommen. `getBusy` liefert `busy.get(id) || null` wie vorher der Ausdruck in `view`. Keine zusätzliche Sperre, keine Verschachtelung derselben ID (MR-04); die Aufrufstellen sind dieselben wie im Referenzstand.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 61/61 bestanden |
| `node18 --test` | 61/61 bestanden |

Neu geprüft: Reihenfolge pro ID, Parallelität verschiedener IDs, Busy-Text während und nach der Aktion, Weiterlaufen nach Fehler, withApp mit 404, gleicher App-Referenz, Setzen/Löschen von `error` bzw. `checkError` mit Speichern, kein Speichern wenn die App während der Aktion entfernt wurde (Erfolg und Fehler).

**Offene Punkte:** keine. **Nächster Schritt:** MIG-08.

## MIG-08 – Dienstverwaltung (11.12.2026)

**Neue Datei:** `backend/modules/services/lifecycle.js` (startApp, stopApp, restartApp, isRunning; callStop privat). Test: `test/unit/lifecycle.test.js`.

**Geändert:** `panel.js` nutzt das Modul. Die Neustart-Aktion der API ruft `restartApp` (stop, dann start) statt beider Aufrufe einzeln; `wantRunning = true` setzt weiterhin die API vorher.

**Verhalten:** unverändert, Start- und Stoppschritte samt Fehlerpfaden wörtlich übernommen: Registry prüfen → Version prüfen → Datei bestimmen → Cache löschen und laden → Vertrag prüfen → Datenordner → init (20 s) → Server → Registry → Protokoll. Stopp: Registry-Eintrag zuerst entfernen → Server schließen (3 s) → stop() (5 s, optional) → Cache löschen → Protokoll. Kein eigener Zustand, kein Setzen von `wantRunning`, keine Sperre.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 64/64 bestanden |
| `node18 --test` | 64/64 bestanden |

Neu geprüft: Start mit Datenordner und `ctx.log`, Host-Flag in der App, doppelter Start/Stopp ohne Wirkung, `wantRunning` bleibt unberührt, Cache nach Stopp leer, Neustart lädt geänderte Datei, Fehler ohne Version (409), Syntaxfehler (500), Vertragsfehler (500), init-Fehler mit stop() und Cache-Löschen (500), belegter Port mit stop() (409), fehlendes und fehlschlagendes stop() im Protokoll. Nicht geprüft: 20-s-Timeout von init() und 5-s-Timeout von stop() (Code unverändert, zu langsam für Tests).

**Offene Punkte:** keine. **Nächster Schritt:** MIG-09.

## MIG-09 – Versionsverwaltung (11.12.2026)

**Neue Dateien:** `backend/modules/versions/compare.js` (isNewer; parseVersion privat), `installer.js` (install), `switcher.js` (switchTo; cleanupVersions privat), `updater.js` (checkApp, updateApp, rollbackApp, noReleaseText), `scheduler.js` (autoCheck). Test: `test/unit/versions.test.js`.

**Geändert:** `panel.js` enthält keine Versionslogik mehr; addApp (bis MIG-10), API und main nutzen die Module. Der Zeitgeber für autoCheck bleibt in main.

**Verhalten:** unverändert, Code wörtlich übernommen. Downloads in alter Reihenfolge, Prüfkontext aus `getApps()`, keine Registrierung in install. switchTo: stop → current/previous → speichern → ggf. start; bei Fehlschlag zurücksetzen, bei frisch installierter Version skip setzen und löschen, speichern, alte Version starten, Fehler werfen; nach Erfolg aufräumen. Manuelle Operationen sperren nicht selbst, autoCheck sperrt je App genau einmal mit withApp (Fehlerfeld `checkError`). Versionsvergleich unverändert (drei Zifferngruppen).

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 71/71 bestanden |
| `node18 --test` | 71/71 bestanden |

Neu geprüft (zusätzlich zu den Verhaltenstests für Update, Vorabversion, kaputtes Update, Rollback, Aufräumen und Auto-Update nach Neustart): Texte von noReleaseText, install ohne Registrierung und Start, gestoppte App wird aktualisiert und bleibt gestoppt, Aufräumen auf zwei Versionen, Rollback ohne Vorversion (409), kein Release (404) mit gesetztem lastCheck, erste Version ohne alte Version startet nicht, autoCheck mit Auto-Update aus, übersprungener Version, fehlgeschlagenem Auto-Update (error, skip, Löschen, Speichern, kein neuer Versuch), Suchfehler in `checkError` und Protokoll.

**Bestätigtes Ist-Verhalten (keine Änderung):** R-03 – bei gestoppter App wird eine Version, die nicht startet, ohne Startversuch übernommen. R-15 – starten alte und neue Version nicht, meldet der Fehlertext trotzdem „Version … läuft weiter“, das Protokoll enthält „Auch Version … startet nicht“. Beides ist durch Tests festgehalten, damit es nicht unbemerkt geändert wird.

**Offene Punkte:** keine. **Nächster Schritt:** MIG-10.

## MIG-10 – Repository-Verwaltung (11.12.2026)

**Neue Dateien:** `backend/modules/repositories/identity.js` (parseRepo, repoId), `backend/modules/repositories/repository-service.js` (addApp, configureApp, removeApp). Test: `test/unit/repositories.test.js`.

**Geändert:** `panel.js` delegiert PATCH an `configureApp` und DELETE an `removeApp`; `parseRepo`/`repoId` kommen für die Exporte aus `identity.js`.

**Verhalten:** unverändert. addApp prüft doppelte IDs vor und in der Warteschlange, wirft bei ungültiger Adresse weiterhin synchron, lässt die App bei Startfehler installiert (`wantRunning=false`, `error`, gespeichert). configureApp läuft wie bisher ohne Sperre (R-06), validiert den Kanal vor jeder Änderung, setzt bei Kanalwechsel `latest`/`skip` zurück und wertet nur `autoUpdate === true` als an. removeApp nutzt withApp genau einmal und löscht nur den Ordner der betroffenen App (Versionen und Daten), wie bisher.

**Abweichung:** `configureApp(id)` meldet für eine unbekannte ID 404 „App nicht gefunden“. Über die API ist das nicht erreichbar (der Router prüft vorher mit demselben Text); die Prüfung ist nötig, weil die Funktion jetzt eine ID statt der App bekommt.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 76/76 bestanden |
| `node18 --test` | 76/76 bestanden |

Neu geprüft: Voreinstellungen beim Anbinden (Kanal, Auto-Update, Meldung), Startfehler beim Anbinden, gleichzeitiges Anbinden desselben Repos (zweites 409 aus der Warteschlange), synchroner Fehler bei ungültiger Adresse, Kanalwechsel mit Zurücksetzen, gleicher Kanal ohne Zurücksetzen, strenges `autoUpdate`, ungültiger Kanal ohne Teiländerung, Speichern und Protokoll, Entfernen ohne fremde App-Daten anzufassen, zweites Entfernen 404.

**Offene Punkte:** keine. **Nächster Schritt:** MIG-11.

## MIG-11 – API (11.12.2026)

**Neue Dateien:** `backend/api/security.js` (hostAllowed, parseJsonBody), `backend/api/presenter.js` (view), `backend/api/router.js` (createPanelRouter, json), `backend/api/handler.js` (createPanelHandler). Test: `test/unit/api.test.js`.

**Geändert:** `panel.js` enthält keine API mehr. `main` erzeugt den Server-Handler mit `createPanelHandler(createPanelRouter(FRONTEND))`; bis MIG-12 kommt das HTML noch aus der Konstante in `panel.js`. `hostAllowed` für die Exporte kommt aus `security.js`.

**Verhalten:** unverändert, Routen wörtlich übernommen. Der Router liest keine Dateien und kennt die Herkunft des HTML nicht (AE-09); `/` und `/index.html` liefern dasselbe eingesetzte HTML. `json` liegt im Router, der Handler importiert es von dort (kein Zyklus). Start/Stop/Restart/Check/Update/Rollback laufen genau einmal in withApp, `wantRunning` und `checkError` wie bisher; PATCH/DELETE delegieren an die Repository-Funktionen, POST `/api/apps` an addApp ohne zusätzliche Sperre. Host-Prüfung vor dem Lesen des Body.

**Tests:**

| Befehl | Ergebnis |
|---|---|
| `node --test` (Node 22) | 84/84 bestanden |
| `node18 --test` | 84/84 bestanden |

Neu geprüft: Test-HTML einsetzbar, Felder von `/api/panel`, `/api/apps`, Protokolle, AppView exakt (ohne `dir` und Asset-Adressen, Fallbacks auf `null`, Name aus dem Repo), 404/405/415/400 für Pfade, Methoden und Inhalte, Content-Type mit Zusatz und Großschreibung, leerer Body → `{}`, `start` setzt `wantRunning` auch bei Fehler, PATCH und Stopp über den Router, Handler mit 403 ohne Router-Aufruf, PanelError-Status, unerwarteter Fehler → 500 mit Stack im Panel-Protokoll, 413 ohne Router-Aufruf.

**Beobachtung:** Fehlertexte, die Node beim Laden einer fehlenden `bundle.js` erzeugt, enthalten die „Require stack“-Liste. Sie nennt bei den Quellen die beteiligten Moduldateien, im Bundle nur `panel.js` (vorher ebenfalls nur `panel.js`). Der von Panel-Code erzeugte Text ist gleich.

**Offene Punkte:** keine. **Nächster Schritt:** MIG-12.

## MIG-12 – Frontend (11.12.2026)

**Neue Dateien:** `frontend/index.html`, `frontend/styles/main.css`, `frontend/main.js` (Controller), `frontend/scripts/{api,state,dom,format,polling,actions}.js`, `frontend/components/{connection,toast,logs,app-card}.js`, `scripts/frontend.js` (`buildFrontendHtml`). `package-lock.json` (neu, für die Entwicklungsabhängigkeit).

**Geändert:** `panel.js` enthält keine FRONTEND-Konstante mehr; `main` übergibt `frontendHtml()` aus `backend/start-context.js` an `createPanelRouter`. `start-context.js` liefert bei Quellen das HTML über `scripts/frontend.js`. `package.json`: `esbuild` 0.28.2 als exakt festgelegte devDependency.

**Verhalten:** unverändert. `index.html` ist das bisherige HTML, in dem der `<style>`- und der `<script>`-Block durch Verweise auf `styles/main.css` und `main.js` ersetzt sind. `scripts/frontend.js` setzt daraus wieder eine einzige HTML-Seite zusammen: CSS unverändert (nur wieder eingerückt), Browser-JS mit esbuild zu einem Skript gebündelt (`format: iife`, `target: es2017`, `charset: utf8`, ohne Lizenzkommentare). Es bleibt ein einzelnes inline eingebettetes Skript ohne Browser-`require` und ohne ES-Module im Browser. Der Build bricht ab, wenn CSS `</style` oder das Skript `</script` bzw. `<!--` enthält. Aufteilung wie im Plan: `renderApp(app, {pending, lan, logOpen, onAction, onConfigure, onLogToggle})` importiert weder Aktionen noch Abfrage; `createPolling({render})` und `createActions({render, refresh})` sind Fabriken, `main.js` verdrahtet sie, registriert Formular-Submit und Panel-Protokoll-Umschalter und startet wie bisher mit `loadPanel()` und `refresh()`. Zeitlimits, Abfrageintervalle, Beschriftungen und Fehlertexte wörtlich übernommen. Importgraph der Browser-Module ist zyklenfrei (geprüft).

**Prüfungen:**

| Befehl / Prüfung | Ergebnis |
|---|---|
| `node --test` (Node 22) | 84/84 bestanden |
| `node18 --test` | 84/84 bestanden |
| Vergleich des erzeugten HTML mit FRONTEND des Referenzstands | Kopf, IDs und CSS byte-gleich; Unterschied nur im Skriptinhalt (esbuild-Ausgabe statt Originalskript) und ein abschließender Zeilenumbruch |
| UI-Vergleich im Browser (Chromium über Playwright, Hilfsskript außerhalb des Repos, nachgebautes GitHub, temporäre Datenordner): 14 Schritte mit Referenz-`panel.js` und neuem Stand – Anbinden mit Fehler, Anbinden, Suchen, Aktualisieren, App-Protokoll, Kanalwechsel, fehlschlagendes Update, Auto-Update aus, Stoppen, Zurück (mit Bestätigungsdialog), Starten, Panel-Protokoll, Verbindungsabbruch | DOM von `<main>` und Toast nach jedem Schritt identisch (Uhrzeiten normalisiert); keine JavaScript-Fehler; Browser-Meldungen in beiden Fällen gleich (erwartete 404/500/Verbindungsfehler der Abfragen) |

**Abweichung:** Der Start aus den Quellen (`node panel.js`, später `npm start`) braucht jetzt die Entwicklungsabhängigkeit esbuild (`npm install`), weil das Frontend beim Start gebündelt wird. Für die Auslieferung (`dist/panel.js`, MIG-13) gilt das nicht; dort ist das HTML fest eingebettet.

**Offene Punkte:** Prüfung im Browser von Node.js Lab auf dem iPad bleibt Teil der manuellen Abnahme (AK-09). **Nächster Schritt:** MIG-13.

## MIG-13 – Einstieg, Build, Projektdateien (11.12.2026)

**Neue Dateien:** `backend/main.js` (neuer Einstieg), `scripts/build.js` (Build), `scripts/run-dist-tests.js` (isolierter Test der Auslieferung), `dist/panel.js` (erzeugt), `.gitattributes`.

**Entfernt:** Root-`panel.js` (AE-07). Ihr Inhalt war zuletzt nur noch der Übergangseinstieg; er steht jetzt unverändert in `backend/main.js` (nur relative Pfade angepasst, Kopfkommentar um Start der Quellen ergänzt).

**Geändert:** `package.json` (`main` und `start` auf `backend/main.js`, neu `build` und `test:dist`), `test/panel.test.js` und `test/exports.test.js` (Einstieg über `PANEL_ENTRY`, Standard `backend/main.js`; keine Assertion geändert), `.github/workflows/test.yml`, `.gitignore` (nur Kommentare), `README.md`.

**Verhalten:** unverändert. Startreihenfolge wie bisher: Host-Flag beim Laden des Einstiegs (auch mit `__PANEL_NO_START__`), `loadState`, Fehlerbehandlung, Server erzeugen und `listen` anstoßen (ohne auf den Callback zu warten), gewünschte Apps über `withApp` starten, nach `Promise.all` `autoCheck` und Intervall bei `CHECK_MINUTES > 0`. Die vier Exporte und der Test-Guard sind gleich.

**Build (`npm run build`):** esbuild bündelt ab `backend/main.js` (`platform: node`, `format: cjs`, `target: node18`, `charset: utf8`, nicht minimiert, Kopfkommentar mit Hinweis „nicht von Hand bearbeiten“). Ein Plugin ersetzt `backend/start-context.js` durch eine Fassung mit `baseDir: __dirname` (Ordner der ausgelieferten Datei) und dem fertigen HTML als String; `scripts/frontend.js` und esbuild gelangen dadurch nicht ins Bundle. Der Build bricht ab, wenn andere Dateien als `backend/` und `shared/` im Bundle landen würden. `require(file)`, `require.resolve` und `require.cache` im Modul-Lader bleiben der native `require` der Datei; `"use strict"` bleibt erhalten (Datei und jedes Modul). Ergebnis: eine Datei, ca. 69 KB, 38 Quelldateien, nur eingebaute Node-Module.

**Auslieferung (Entscheidung):** `dist/panel.js` wird eingecheckt. Gründe: Auf dem iPad wird wie bisher eine einzelne Datei aus dem Repo geholt, ohne Build-Werkzeug; die GitHub-Releases dieses Repos gehören zur Beispiel-App Aufgabenliste (das Panel lädt sie beim Anbinden von `cloud7too9/Server-Panel_iPad`) und kommen für das Panel nicht in Frage; CI-Artefakte laufen ab und brauchen eine Anmeldung. Gegen veraltete Dateien: Die CI baut neu und bricht ab, wenn sich `dist/` dadurch ändert. `.gitattributes` markiert die Datei als erzeugt (`linguist-generated`). Betriebsdaten bleiben ignoriert; `panel-data/` gilt auch neben `dist/panel.js`.

**Datenpfade:** keine Migration nötig. Ausgelieferte Datei: `panel-data/` neben `panel.js` wie bisher; Quellen: `panel-data/` im Projektordner wie bisher beim Start der Root-`panel.js`. Wer die alte `panel.js` durch die neue ersetzt, behält seine Daten.

**Tests und Prüfungen:**

| Befehl / Prüfung | Ergebnis |
|---|---|
| `npm test` bzw. `node --test` (Node 22) | 84/84 bestanden |
| `node18 --test` | 84/84 bestanden |
| `npm run test:dist` (Node 22): Build, Kopie von `dist/panel.js` allein in leerem temporärem Ordner, `test/panel.test.js` und `test/exports.test.js` gegen diese Kopie | 20/20 bestanden |
| dasselbe mit Node 18 (`node18 scripts/build.js && node18 scripts/run-dist-tests.js`) | 20/20 bestanden |
| `GET /` der Bundle-Kopie (Arbeitsverzeichnis `/`) gegen `buildFrontendHtml()` der Quellen | byte-gleich (19.415 Bytes) |
| Build zweimal hintereinander | gleicher SHA-256 |
| Build in einer Kopie der Quellen in anderem Ordner nach `npm ci`, mit Node 18 | gleicher SHA-256 wie im Repo |
| `npm start` (Quellen, temporärer Datenordner) | startet, `GET /` 200 |

**Abweichungen:** keine fachlichen. Hinweis: Der Start aus den Quellen braucht `npm install` (esbuild, siehe MIG-12); die ausgelieferte Datei braucht nichts.

**Offene Punkte:** CI auf GitHub läuft erst nach einem Push; lokal sind die Schritte nachgestellt (siehe MIG-14). **Nächster Schritt:** MIG-14.

## MIG-14 – Abschließende Verifikation (11.12.2026)

**Geändert:** `test/panel.test.js` – neue Testgruppe „App-Datei laden und Datenordner“ (siehe unten), Option `countInits` der Test-App (nur in den neuen Tests benutzt), `createPanel` kann Einstiegsdatei und Arbeitsverzeichnis wählen, `panel.stop()` erkennt auch per Signal beendete Prozesse (vorher hing ein zweites `stop()`). `test/exports.test.js` räumt seinen temporären Ordner auf. Keine bestehende Assertion geändert, kein Produktionscode geändert.

**Ergänzte Regressionstests** (laufen gegen Quellen und gegen die ausgelieferte Datei):

- *lädt bundle.js bei jedem Start neu: Neustart, Stopp/Start, Update, Zurück* – die Test-App zählt `init()`-Aufrufe je Modulinstanz; nach jedem Vorgang muss der Zähler 1 sein. Gegenprobe: Mit vorübergehend abgeschaltetem Löschen aus `require.cache` schlägt der Test fehl („Neustart lädt die Datei neu“); danach wiederhergestellt.
- *relativer PANEL_DATA gilt ab dem Arbeitsverzeichnis* – Panel mit anderem Arbeitsverzeichnis und `PANEL_DATA=rel-daten`; `state.json`, App-Daten und Versionen liegen dort.
- *ohne PANEL_DATA: panel-data neben der ausgelieferten Datei, unabhängig vom Arbeitsverzeichnis* – kopiert die Einstiegsdatei in einen eigenen temporären Ordner und startet sie aus einem anderen Arbeitsverzeichnis. Nur mit `PANEL_ENTRY` (test:dist); bei den Quellen wäre der Standard der Projektordner, den Tests nicht anfassen. Im Quellenlauf daher als übersprungen gemeldet.

**Testläufe (Endstand):**

| Befehl | Node 22.23.5 | Node 18.20.8 |
|---|---|---|
| `npm test` / `node --test` (Quellen) | 88 Tests: 87 bestanden, 1 übersprungen (nur für Bundle), 0 Fehler | ebenso |
| `npm run test:dist` (Build, Kopie von `dist/panel.js` allein in leerem Ordner) | 24/24 bestanden | 24/24 bestanden |
| CI-Schritte nachgestellt in frischem Klon (`npm ci`, `npm run build`, Prüfung `dist/` unverändert, `npm test`, `npm run test:dist`) | – | alle bestanden, `dist/` aktuell |

**Weitere Prüfungen** (Hilfsskripte außerhalb des Repos, nachgebautes GitHub, nur temporäre Ordner):

| Prüfung | Ergebnis |
|---|---|
| Importgraph `backend/` + `shared/` (39 Dateien, 116 interne Importe) | keine Zyklen; keine Schichtverletzung (Basis ← Infrastruktur ← Core ← Module ← API ← main, Importe nur auf gleiche oder tiefere Ebene); einzige Ausnahme `start-context.js → scripts/frontend.js`, nur beim Quellenstart, im Bundle ersetzt; nur eingebaute Node-Module |
| Exporte aller Backend-Module | keine Map/Set-Objekte exportiert; Zustände je genau ein Eigentümer: `storage/state.js` (Apps), `runtime/registry.js` (laufende Apps), `logging/logger.js` (Protokolle), `core/actions/queue.js` (Warteschlangen, busy) |
| Funktionszuordnung | alle 64 benannten Funktionen der Referenz-`panel.js` (Backend und Oberfläche) in den neuen Quellen definiert |
| HTTP-API: 48 gleiche Anfragen an Referenz-`panel.js` und an eine isolierte Kopie von `dist/panel.js` (Host-/CSRF-Prüfung, 403/404/405/413/415/400/409/422/500, Anbinden, Prüfsumme, Node-Version, Ports, PATCH, Suche, kaputtes Update, Update, Neustart, Stopp, Zurück, Start, Protokolle, Entfernen, App-Anfragen mit Query und Body) | Status, Content-Type, Cache-Control und Inhalt gleich (Zeiten, Ports, Pfade normalisiert); einzige Unterschiede `GET /` und `/index.html`: Skriptinhalt (esbuild-Ausgabe, siehe MIG-12) |
| UI im Browser: Referenz gegen isolierte Kopie von `dist/panel.js`, 14 Schritte wie in MIG-12 | identisch, keine JavaScript-Fehler |
| Datenübernahme: Referenz-`panel.js` bindet an und aktualisiert, dann `dist/panel.js` auf denselben Datenordner, dann wieder die Referenz | App läuft weiter (Version, vorherige Version, Einstellungen, App-Daten übernommen); Zurückwechseln mit der neuen Datei, danach liest die alte Datei den Stand wieder; gleiche Felder in `state.json` |
| Build zweimal, mit Node 22 und Node 18, sowie in anderem Ordner nach `npm ci` | jedes Mal SHA-256 `458efe8c…a2ee6b5` |
| Bundle-Inhalt | nur `require` von `crypto`, `fs`, `http`, `https`, `net`, `os`, `path`; kein esbuild, kein `scripts/frontend` |

**Build-Abnahme:**

| ID | Ergebnis | Nachweis |
|---|---|---|
| B-01 | erfüllt | `dist/panel.js`, eine Datei, läuft allein in leerem Ordner (test:dist) |
| B-02 | erfüllt | `target: node18`; test:dist mit Node 18.20.8 und 22.23.5 |
| B-03 | erfüllt | Build prüft, dass nur `backend/` und `shared/` gebündelt sind; nur eingebaute Module; isolierter Test ohne Quellen und `node_modules` |
| B-04 | erfüllt | HTML fest eingebettet (byte-gleich zu `buildFrontendHtml()`), Router bekommt es per `createPanelRouter(html)` |
| B-05 | erfüllt | Verhaltenstests gegen das Bundle laden Test-Apps (`bundle.js`) zur Laufzeit |
| B-06 | erfüllt | Regressionstest „lädt bundle.js bei jedem Start neu“ gegen das Bundle, mit Gegenprobe |
| B-07 | erfüllt | Standard neben der Datei bei anderem Arbeitsverzeichnis; relativer `PANEL_DATA` ab Arbeitsverzeichnis; absoluter `PANEL_DATA` in allen übrigen Tests |
| B-08 | erfüllt | `exports.test.js` gegen das Bundle |
| B-09 | erfüllt | `exports.test.js`: kein Server, kein Datenordner mit `__PANEL_NO_START__` |

**Abnahmekriterien Phase 1:**

| ID | Stand | Nachweis |
|---|---|---|
| AK-01 | erfüllt | 64/64 Funktionen zugeordnet; Zuordnung je MIG-Abschnitt in diesem Protokoll |
| AK-02 | erfüllt | bestehende 15 Verhaltenstests unverändert bestanden gegen `backend/main.js`, Node 18 und 22 |
| AK-03 | erfüllt | Verhaltenstests, `test/unit/api.test.js`, API-Vergleich mit 48 Anfragen |
| AK-04 | erfüllt | Betriebsstruktur unverändert (MIG-00), Datenübernahme alt → neu → alt geprüft; Löschen nur über die bestehende Entfernen-Funktion |
| AK-05 | erfüllt | Importgraph ohne Zyklen (Backend und Browser-Module, MIG-12) |
| AK-06 | erfüllt | ein Eigentümer je Zustand, keine Map-Exporte |
| AK-07 | erfüllt | reproduzierbarer Build, B-01 bis B-09 |
| AK-08 | erfüllt | test:dist 24/24 auf Node 18 und 22, isoliert |
| AK-09 | **offen** | praktischer Test in Node.js Lab auf dem iPad durch den Nutzer (Ablauf im Migrationsplan, MIG-14). Desktop-Tests ersetzen ihn nicht. |
| AK-10 | erfüllt, soweit automatisch prüfbar | keine beabsichtigte Verhaltensänderung; Unterschiede: Skript der Oberfläche gebündelt (MIG-12), zusätzliche 404-Prüfung in `configureApp` ohne Auswirkung über die API (MIG-10), Quellenstart braucht esbuild; Root-`panel.js` entfernt (MIG-13) |

**Bekannte Risiken:** R-01 bis R-15 unverändert, keine stillschweigenden Korrekturen. R-03 und R-15 sind durch Tests als Ist-Verhalten festgehalten (MIG-09).

**Offene Punkte:**
- AK-09: iPad-Test in Node.js Lab durch den Nutzer: `dist/panel.js` als `panel.js` starten, Oberfläche im Browser öffnen, vertrauenswürdige Test-App anbinden, Start/Stopp/Neustart, Release-Suche und Update, absichtlich fehlerhaftes Test-Release und Zurückwechseln, Panel-Neustart mit erhaltenem Zustand, getrennte App-Daten. Keine echten Nutzerdaten für Fehlertests.
- CI auf GitHub läuft erst nach dem Push des Branches.

**Nächster Schritt:** manuelle Abnahme AK-09. Phase 2 und 3 nicht begonnen.
