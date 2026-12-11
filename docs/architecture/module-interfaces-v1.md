# Interne Modulschnittstellen – V1

Signaturen sind beschreibende Typnotation, kein TypeScript-Implementierungsauftrag. CommonJS, Node 18. Öffentliche Modulgrenzen von dateiinternen Exporten unterscheiden: eine Funktion kann zwischen Dateien desselben Moduls exportiert sein, ohne Teil des öffentlichen Modulvertrags zu sein. Abhängigkeiten ausschließlich in der Richtung gemäß Architektur; `main.js` verdrahtet. Die bestehenden Fehlertexte, Statuscodes, Nebenwirkungen und Reihenfolgen sind maßgeblich.

## Gemeinsame Datentypen
JSDoc zentral in `shared/contracts/types.js` (AE-08, nachrangig). `constants.js` enthält `REQUIRED_ASSETS = ['bundle.js','bundle.js.sha256','host.json']`.

```ts
interface AppState {
  id: string; repo: string; channel: 'stabil' | 'vorab';
  autoUpdate: boolean; wantRunning: boolean;
  current: InstalledVersion | null; previous: InstalledVersion | null;
  latest: Release | null; lastCheck: string | null; addedAt: string;
  skipVersion: string | null; skipReason: string | null;
  error: string | null; checkError: string | null;
}
interface Release {
  tag: string; version: string; prerelease: boolean;
  publishedAt: string | null; url: string | null;
  assets: {'bundle.js': string; 'bundle.js.sha256': string; 'host.json': string};
}
interface InstalledVersion {
  version: string; tag: string; prerelease: boolean; name: string;
  commit: string | null; port: number; dir: string; installedAt: string;
}
interface RunningApp { mod: AppModule; server: HttpServer; file: string }
interface HostManifest { name: string; port: number; minNode: number; version: string; commit: string }
interface AppModule {
  name: string; version: string;
  init(ctx: {dataDir: string; log: (msg: string) => void}): unknown | Promise<unknown>;
  handle(req: {method: string; path: string; query: Record<string,string>; headers: object; body: Buffer}): AppResponse | Promise<AppResponse>;
  stop?(): unknown | Promise<unknown>;
}
interface AppResponse { status: number; headers?: object; body?: unknown }
interface HttpResponse { status: number; headers: object; body: Buffer }
interface AddAppInput { repo: string; channel?: 'stabil' | 'vorab'; autoUpdate?: boolean }
interface AddAppResult { app: AppState; message: string }
interface AppConfiguration { channel?: 'stabil' | 'vorab'; autoUpdate?: boolean }
interface OccupiedPort { port: number; appId: string; name: string }
interface ValidationContext { appId: string; panelPort: number; nodeMajor: number; occupiedPorts: OccupiedPort[] }
```

Typen beschreiben den vorgesehenen Vertrag, nicht strengere Laufzeitvalidierung: heutiger Code akzeptiert manche abweichenden Metadaten; das bleibt in Phase 1 unverändert. `commit` ist z. B. im Ist-Code nicht typgeprüft. `dir` beschreibt den relativen Installationspfad. `HttpServer` bezeichnet den nativen Node-HTTP-Server.

## Infrastructure

### Storage – `infrastructure/storage`
Eigentümer von `state = { apps: [] }`; keine direkte Ausfuhr. Abhängigkeiten: fs, path, config, filesystem/atomic, logging, utils/errors.

| Funktion | Ergebnis / Vertrag |
|---|---|
| `loadState()` | void; lädt JSON, fehlende Datei zulässig, beschädigte Datei sichern wie bisher. |
| `saveState()` | void; JSON atomar schreiben. |
| `getApps()` | AppState[]; flache Kopie der Liste, dieselben App-Referenzen. |
| `findApp(id)` | AppState oder null; aktuelle Referenz. |
| `registerApp(app)` | void; Liste verändern, nicht selbst speichern. |
| `unregisterApp(id)` | void; Liste verändern, nicht selbst speichern. |
| `appDir(id)` | string; zentraler App-Basispfad. Weitere Pfadfunktionen bei AE-11 zulässig. |

### Logging – `infrastructure/logging/logger.js`
Eigentümer `logs` (Map). `addLog(id,message): void`, `panelLog(message): void`, `getLogs(id): string[]`, `clearLogs(id): void`. `getLogs` liefert leere Liste bei fehlender ID; keine Map exportieren. 300 Zeilen je ID, Format und Konsolenausgabe erhalten. Abhängigkeiten: config, utils/time.

### Filesystem – `infrastructure/filesystem`
Zustandslos. `writeAtomic(file,text): void` (tmp, fsync, rename); `writeVersion(dir, files: Record<string,Buffer|string>): void` (tmp-Verzeichnis, Ziel ersetzen, cleanup bei Fehler); `removeDirectory(dir): void` (rekursiv, force); `listDirectories(dir): string[]` (wie readdirSync tatsächlich alle Einträge; Cleanup behandelt Lese-Fehler wie bisher). Abhängigkeiten: fs/path. Keine fachliche Löschentscheidung.

### Network – `infrastructure/network`
Zustandslos. `httpGet(url,headers): Promise<HttpResponse>` (interner Redirect-Zähler, 5 Weiterleitungen, 20 MB, 30 s Socket-Timeout); `readBody(req,res,done): void` (1 MB, 413 bei Überschreitung); `send(res,status,headers,body): void`; `lanAddresses(): string[]` (IPv4, nicht intern). Abhängigkeiten: http/https/os, config. Kein GitHub-Wissen.

### GitHub – `infrastructure/git`
Zustandslos. `latestRelease(app): Promise<Release|null>` (nur `repo` und `channel` lesen); `downloadAsset(url,name): Promise<Buffer>`. `githubApi(apiPath)` ist dateiübergreifend intern; API-Fehler wie bisher. Abhängigkeiten: network, config, shared/constants, utils/errors/time. Keine Installation oder Zustandsmutation. Token später, nicht jetzt.

### Runtime – `infrastructure/runtime`
Eigentümer `running`-Map in registry; keine Map exportieren. Abhängigkeiten: network, logging, utils, Node-Standardfunktionen.

| Funktion | Ergebnis / Vertrag |
|---|---|
| `isRunning(id)` | boolean |
| `getRunning(id)` | RunningApp oder null |
| `registerRunning(id,runtime)` / `unregisterRunning(id)` | void |
| `loadModule(file)` | AppModule; native CommonJS-Ladung |
| `forgetModule(file)` | void; nativer Cache, fehlende Datei tolerieren |
| `createServer(handler)` | HttpServer |
| `listen(server,port)` | Promise<void>; App-Server auf 0.0.0.0 |
| `closeServer(server)` | Promise<void>; bisherige Timeout-/Verbindungsbehandlung |
| `appHandler(id,mod)` | RequestHandler; HTTP-Anfrage konvertieren, handle aufrufen, Ergebnis prüfen, 30 s Timeout |

Panel-Server hat separate Bind-Konfiguration. Runtime entscheidet nicht über `wantRunning`.

## Core Actions – `core/actions`
Eigentümer `queues`, `busy` in queue.js. `exclusive<T>(id,label,fn:()=>T|Promise<T>): Promise<T>` serialisiert pro ID, Fehler blockieren Folgeaktionen nicht. `getBusy(id): string|null`. `withApp<T>(id,label,fn:(app:AppState)=>T|Promise<T>,errorField?:'error'|'checkError'): Promise<T>` ruft `exclusive` genau einmal auf, ermittelt App innerhalb der Queue, schreibt/löscht Fehlerfeld und speichert nur, falls App noch existiert. Abhängigkeiten: queue ohne andere Module, execute: queue, storage, utils/errors. Niemals für dieselbe ID verschachtelt sperren.

## Fachliche Module

### Contracts – `modules/contracts`
Zustandslos. `validateChecksum(bundle, checksum): void` (Text der SHA-Datei; erstes Whitespace-Token, lowercase); `parseManifest(text): HostManifest` (JSON); `validateManifest(manifest,context): void` (Port/Panel-Port/andere aktuelle App-Ports/Node-Major); `validateAppModule(mod): void` (nur vorhandene Funktionseigenschaften init/handle prüfen); `getRequiredAssets(): string[]`. `sha256` privat. Abhängigkeiten: crypto, utils/errors, shared/constants. Kontext muss andere Apps nach ID ausschließen und deren Namen erhalten. Reihenfolge der bestehenden Prüfungen beibehalten, keine zusätzliche Schema-Prüfung.

### Services – `modules/services/lifecycle.js`
Zustandslos. `startApp(app): Promise<void>`, `stopApp(app): Promise<void>`, `restartApp(app): Promise<void>` (stop, start), `isRunning(id): boolean` (Registry delegieren). `callStop` privat. Abhängigkeiten: runtime, storage/paths, logging, contracts, config, utils/errors/timeout, fs/path. Start: Cache löschen, laden, Vertrag prüfen, dataDir erstellen, init mit Log-Callback (20 s), HTTP-Server starten, registrieren. Bestehende Fehlerpfade einschließlich stop/Cache-Aufräumen übernehmen. Stop: Registry-Eintrag entfernen, Server schließen (3 s), stop (5 s, optional), Cache löschen. Kein eigenständiges Setzen von `wantRunning`, keine eigene Aktionsqueue.

### Versions – `modules/versions`
Zustandslos; App-Objekte mutieren, Storage persistiert. `checkApp(app): Promise<Release|null>` (lastCheck/latest und save); `install(app,release): Promise<InstalledVersion>` (kein Start); `updateApp(app): Promise<string>`; `rollbackApp(app): Promise<string>`; `autoCheck(): Promise<void>`; `isNewer(a,b): boolean`; `noReleaseText(app): string`. `switchTo(app,inst,what,fresh): Promise<void>` modulinterner Export; `cleanupVersions`, `parseVersion` privat. Abhängigkeiten: services, contracts, core/actions, git, filesystem, storage, logging, config, shared/constants, utils, path. Manual-Operationen werden vom Aufrufer gesperrt, `autoCheck` sperrt selbst je App. `skipVersion/skipReason` und Zeitpunkte der Persistierung erhalten. Installiert ohne Start, wenn `wantRunning=false` beim Wechsel. Rollback bei Startfehler einschließlich bestehender Fehlermeldungen; Risiken separat.

### Repositories – `modules/repositories`
Zustandslos. `parseRepo(input): string`, `repoId(repo): string`, `addApp(input): Promise<AddAppResult>` (kann wie bisher bei ungültiger Adresse synchron werfen), `configureApp(id,changes): AppState`, `removeApp(id): Promise<void>`. Abhängigkeiten: versions, services, core/actions, git, storage, filesystem, logging, utils. `addApp` nutzt exclusive und prüft doppelte IDs vor und in Queue; `removeApp` nutzt withApp; `configureApp` bleibt wie bisher ungesperrt. Kein zusätzlicher Lock in API für remove/add. Bestehende Konfigurations- und Löschreihenfolge erhalten. `removeApp` löscht ausdrücklich die Daten der betroffenen App, nicht unbeteiligte Nutzerdaten.

### Integrations
Nur reservierter Bereich, keine Implementierung/Schnittstellen in Phase 1.

## API
`createPanelRouter(frontendHtml: string): (method,path,headers,rawBody)=>Promise<AppResponse>`; `createPanelHandler(router): RequestHandler`. Fabriken ersetzen direkte Kopplung an FRONTEND (AE-09). `json(status,obj)` in router.js (Export für handler.js); `hostAllowed(hostHeader): boolean`, `parseJsonBody(headers,body): object` in security.js; `view(app): AppView` in presenter.js. Keine eigenen Zustände. Erlaubte Abhängigkeiten: repositories, versions, services, actions, storage, logging, network, config, utils, net. `view` verwendet `isRunning`, `getBusy` und `isNewer`, keine Maps. HTTP-Vertrag und Felder siehe Abhängigkeitsanalyse. `AppView` gibt keine Installationspfade, Asset-URLs oder Modulobjekte aus.

Start/Stop/Restart/Check/Update/Rollback aus API genau einmal mit `withApp` ausführen; start/restart setzen `wantRunning=true`, stop setzt false. Check mit Fehlerfeld `checkError`. PATCH und DELETE an Repository-Funktionen delegieren. Handler erhält Host-Prüfung vor Body-Lesen und PanelError-Statusbehandlung. Frontend-Auslieferung identisch für `/` und `/index.html`.

## Frontend
Keine Frameworks. UI-Zustand bleibt im Browser und enthält `apps`, `panel`, `sigs`, `openLogs`, `pending`, `timer`, `pollError`. `getState()` liefert gemeinsamen veränderbaren UI-Zustand. `toast.t` bleibt bei Toast. Dateiexporte:

| Datei | Vertrag |
|---|---|
| scripts/api.js | `api(method,url,body?,timeoutMs?): Promise<{status,data}>` |
| scripts/state.js | `getState(): UIState` |
| scripts/dom.js | `$(id)`, `h(tag,props,children)` |
| scripts/format.js | `when(iso)`, `appUrl(port,host?)` |
| components/connection.js | `setConnected(on): void` |
| components/toast.js | `toast(msg): void` |
| components/logs.js | `refreshLogs(): Promise<unknown[]>`; Toggle-Handler über Controller |
| components/app-card.js | `renderApp(app,{pending,lan,logOpen,onAction,onConfigure,onLogToggle}): HTMLElement` |
| scripts/polling.js | `createPolling({render}): {loadPanel,refresh}` |
| scripts/actions.js | `createActions({render,refresh}): {act,patch,handleAddSubmit}` |
| main.js | `render()` und Initialisierung intern; erstellt Fabriken, registriert DOM-Events |

Callback-Präzisierung für die Migration: `onAction(app,action,confirmText?)`; `onConfigure(app,changes,after?)` (Kanalwechsel löst anschließend Check aus); `onLogToggle(id,open)` aktualisiert UI-Zustand und Log-Anzeige. Controller darf über Closures die erst danach erzeugten Aktionen aufrufen; keine Verwendung vor Initialisierung. Darstellung importiert Actions/Polling nicht. Polling verwendet 1 s bei Busy, sonst 4 s; API 8 s Standard, lange Aktionen/Anbinden 180 s; Toast 4,5 s; zusätzliche Refresh-Auslösung 300 ms wie bisher. Element-IDs, CSS, Beschriftungen, Bestätigungen, URL-Verhalten und Fehlerbehandlung bewahren.

## Einstieg / Build
`backend/main.js` ist neuer Quellen-Einstieg und Composition Root. `main()` setzt Server und Scheduler auf, erhält fertiges HTML ggf. über Build-Adapter. Import bei `global.__PANEL_NO_START__` startet keine Server. Testzugang zu `parseRepo`, `repoId`, `isNewer`, `hostAllowed` über neue Einstiegsexporte oder direkte Imports mit äquivalenter Testabdeckung. Bundle soll die vier bisherigen Exporte ebenfalls bereitstellen. `global.__IPAD_HOST__` vor dynamischer App-Ladung setzen; bisherige Import-Semantik nach Möglichkeit bewahren. Genaue Build-Technologie ist offen; keine Produktionsabhängigkeit, keine Seitendateien erforderlich.
