# Architektur – V1

## Leitbild
Modularer Monolith: ein Verwaltungs-Backend und ein Browser-Frontend; angebundene Apps bleiben eigenständige Release-Artefakte, laufen aber weiterhin im selben Node-Prozess. Jede App bekommt einen eigenen HTTP-Server/Port. Keine Prozessisolation und kein separater Prozessmanager vorausgesetzt. Frontend und Backend werden bei Auslieferung zu einer Datei zusammengeführt.

```mermaid
flowchart TD
  B[Browser in Node Lab] --> API[Panel HTTP API]
  API --> M[Repositories / Versions / Services / Contracts]
  API --> C[Core Actions]
  M --> C
  M --> I[Infrastructure]
  C --> I
  API --> I
  I --> U[Utils / Config / Shared]
  M --> U
  I --> N[Node-Standardmodule]
  I --> A[App-Bundles: init / handle / stop]
```

`main.js` verbindet die Module und darf alle benötigten Ebenen importieren. Pfeile zeigen Abhängigkeiten. Infrastruktur darf keine fachlichen Module importieren. `shared` und Hilfsfunktionen sind unterste gemeinsame Bausteine. Kein zyklischer Import. Frontend kommuniziert nur über HTTP. API verwendet Presenter, Core und fachliche Schnittstellen. Admin-Integration ist eine spätere Erweiterung.

## Zielstruktur
`├──` = Bestandteil des aktuellen Plans; `└..` = mögliche spätere Erweiterung. Kommentare geben Aufgaben an. Build-Hilfsdateien dürfen im erforderlichen Umfang konkretisiert werden; keine leeren Platzhalter erzwingen.

```text
Server-Panel_iPad/
├── frontend/                         // Browser-Oberfläche
│   ├── index.html                    // Seitenstruktur
│   ├── styles/
│   │   └── main.css                  // Bestehende Gestaltung
│   ├── scripts/
│   │   ├── api.js                    // HTTP-Client
│   │   ├── state.js                  // UI-Zustand
│   │   ├── polling.js                // Datenaktualisierung
│   │   ├── actions.js                // Benutzeraktionen
│   │   ├── dom.js                    // DOM-Helfer
│   │   └── format.js                 // Zeiten und URLs
│   ├── components/
│   │   ├── app-card.js               // App-Karte
│   │   ├── connection.js             // Verbindungsstatus
│   │   ├── logs.js                   // Protokollanzeige
│   │   └── toast.js                  // Benachrichtigung
│   └── main.js                       // UI-Controller
├── backend/                          // Verwaltungslogik
│   ├── api/
│   │   ├── router.js                 // Routen und JSON-Antworten
│   │   ├── handler.js                // HTTP-Adapter
│   │   ├── security.js               // Host- und JSON-Prüfung
│   │   └── presenter.js              // AppView erzeugen
│   ├── core/actions/
│   │   ├── queue.js                  // Warteschlange pro App
│   │   └── execute.js                // Kontext und Fehlerspeicherung
│   ├── modules/
│   │   ├── repositories/
│   │   │   ├── identity.js            // Repo-Adresse und ID
│   │   │   └── repository-service.js  // Anbinden, Konfigurieren, Entfernen
│   │   ├── versions/
│   │   │   ├── compare.js             // Versionsvergleich
│   │   │   ├── installer.js           // Release-Installation
│   │   │   ├── switcher.js            // Wechsel und Rollback
│   │   │   ├── updater.js             // Manuelle Update-Operationen
│   │   │   └── scheduler.js           // Automatische Updates
│   │   ├── contracts/
│   │   │   ├── checksum.js            // Prüfsumme prüfen
│   │   │   ├── manifest.js            // Manifest prüfen
│   │   │   └── app-contract.js        // Modulexporte prüfen
│   │   ├── services/
│   │   │   └── lifecycle.js           // Start, Stop, Restart
│   │   └.. integrations/             // Spätere Admin-Integration
│   ├── infrastructure/
│   │   ├── git/
│   │   │   ├── github-client.js       // GitHub-Zugriff
│   │   │   └── releases.js            // Release-Auswahl
│   │   ├── network/
│   │   │   ├── http-client.js         // Ausgehende Requests
│   │   │   ├── http-helpers.js        // HTTP-Body und Antwort
│   │   │   └── addresses.js           // LAN-Adressen
│   │   ├── filesystem/
│   │   │   ├── atomic.js              // Atomare Zustandsdatei
│   │   │   └── versions.js            // Verzeichnisoperationen
│   │   ├── runtime/
│   │   │   ├── registry.js            // Laufende Apps
│   │   │   ├── module-loader.js       // Native CommonJS-Ladung
│   │   │   ├── server.js              // HTTP-Server-Operationen
│   │   │   └── app-handler.js         // App-HTTP-Adapter
│   │   ├── storage/
│   │   │   ├── state.js               // Persistenter Zustand
│   │   │   └── paths.js               // App-Pfade
│   │   └── logging/
│   │       └── logger.js              // Protokolle
│   ├── utils/
│   │   ├── errors.js                  // Fehler
│   │   ├── time.js                    // Uhrzeit
│   │   └── timeout.js                 // Zeitlimits
│   ├── config.js                     // Konfiguration und Basisverzeichnis
│   └── main.js                       // Neuer Einstieg / Composition Root
├── shared/contracts/
│   ├── constants.js                  // Pflicht-Assets
│   └── types.js                      // JSDoc, nachrangig
├── scripts/
│   └── build.js                      // Browser- und Node-Bundle
├── docs/                             // Planungs- und Arbeitsdokumentation
├── test/
│   ├── panel.test.js                 // Bestehende Verhaltenstests
│   └.. unit/                         // Zusätzliche fokussierte Tests bei Bedarf
├── .github/workflows/test.yml        // CI
├── dist/
│   └── panel.js                      // Generierte Einzeldatei
├── AGENTS.md
├── .gitignore
├── README.md
└── package.json
```

Kein Root-`panel.js` in der Zielstruktur. Ggf. erforderlicher Adapter für HTML-Einbettung darf ergänzt werden, ohne den Router an den Speicherort zu koppeln. `dist` ist Ausgabe, kein handgepflegter Quellcode.

## Betriebsstruktur
Bislang `panel-data/state.json` und `panel-data/apps/<id>/{data,versions/<tag>}`. Diese Struktur ist gemäß AE-11 nicht bindend. Beispiel einer möglichen Struktur: `panel-data/config/state.json`, `panel-data/repositories/<id>/releases/<tag>`, `panel-data/storage/<id>/`. Beispiel ist keine Festlegung. Versionierte Programmdateien bleiben von Anwendungsdaten getrennt; der Zustand speichert aktuelle, vorherige und verfügbare Version. Pfade zentral über Config/Storage lösen. Bei Pfadänderung explizit auf vorhandene Daten hinweisen; für Testlauf ggf. nur in neuem Verzeichnis starten, nicht alte Daten ungefragt entfernen. `PANEL_DATA` muss funktionieren. Relativer Installationspfad bleibt relativ zum konfigurierten Datenverzeichnis oder wird nachvollziehbar migriert.

## Zustände
| Zustand | Eigentümer | Lebensdauer |
|---|---|---|
| state | storage/state | persistent (JSON) |
| running | runtime/registry | Prozess |
| logs | logging/logger | Prozess |
| queues, busy | core/actions/queue | Prozess |
| UI state | frontend/scripts/state | Browser |

`wantRunning` ist Soll-Zustand, `isRunning` tatsächlicher Registry-Zustand. `current` bezeichnet installierte Version, `previous` vorherige, `latest` Release auf GitHub. Kein Laufzeitobjekt in JSON. App-Objekte bleiben mutable (AE-03).

## Build und Betrieb
Modularer Node-18-CommonJS-Quellcode + Browser-Bundle/HTML/CSS → Build → `dist/panel.js` → Node Lab. HTML wird in beiden Startvarianten von außen an `createPanelRouter` übergeben. Native externe `require`-Aufrufe und Cache-Löschung müssen funktionieren. Entwicklungs- und Bundle-Tests getrennt (AE-10); iPad-Test manuell. Keine zusätzliche Produktionsabhängigkeit. Bestehende Port-/Sicherheits-/Laufzeitregeln sind in Phase 1 unverändert.
