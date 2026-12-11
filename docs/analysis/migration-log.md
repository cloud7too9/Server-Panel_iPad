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
