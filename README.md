# Server-Panel für das iPad

Eine Oberfläche, mit der du Apps aus GitHub-Repos auf dem iPad betreibst:
Repo eintragen, das Panel lädt das neueste Release, startet die App und hält sie aktuell.

Ausgeliefert wird das Panel als eine einzelne Datei (`dist/panel.js`) ohne Abhängigkeiten; sie läuft mit Node 18 in **Node.js Lab**.
Die Datei wird aus den Quellen in `backend/` und `frontend/` gebaut (siehe [Entwickeln](#entwickeln)).

## Auf dem iPad starten

1. `dist/panel.js` aus diesem Repo auf das iPad laden und als `panel.js` speichern
2. `panel.js` in Node.js Lab öffnen und ausführen
3. In Safari `http://localhost:3000/` öffnen (z. B. in Split View neben Node.js Lab)

Das Panel legt neben `panel.js` den Ordner `panel-data/` an: Einstellungen, geladene Versionen
und die Daten der Apps. Beim nächsten Start laufen alle Apps wieder, die vorher liefen.

**Neue Version des Panels:** die alte `panel.js` durch die neue `dist/panel.js` ersetzen, im selben Ordner.
`panel-data/` bleibt dabei unverändert und wird weiter benutzt; auch eine `panel.js` aus der Zeit vor
der Aufteilung in Quellen lässt sich so ersetzen, ohne dass Daten umgezogen werden müssen.

> iPadOS hält Node.js Lab im Hintergrund oder bei gesperrtem Bildschirm an. Panel und Apps
> antworten dann nicht, bis du Node.js Lab wieder in den Vordergrund holst.

## Repo anbinden

Unter **Repo anbinden** `besitzer/repo` oder den GitHub-Link eintragen.
Zum Ausprobieren: `cloud7too9/Server-Panel_iPad` bindet die Beispiel-App **Aufgabenliste** an (siehe unten).

- **Kanal Stabil:** nur normale Releases
- **Kanal Vorabversion:** auch Releases, die auf GitHub als Vorabversion markiert sind
- **Automatisch aktualisieren:** neue Versionen installiert das Panel selbst

Pro App zeigt das Panel Version, Status, Adresse (auch die WLAN-Adresse für andere Geräte) und ein Protokoll.
Knöpfe: Öffnen, Aktualisieren, Nach Updates suchen, Starten, Stoppen, Neu starten, Zurück zur vorherigen Version, Entfernen.

## So muss ein App-Repo aufgebaut sein

Vorlage: die Aufgabenliste im Branch [`aufgabenliste`](https://github.com/cloud7too9/Server-Panel_iPad/tree/aufgabenliste). Das Repo muss **öffentlich** sein.
Jedes Release braucht diese drei Dateien:

| Datei | Inhalt |
|---|---|
| `bundle.js` | die App in einer Datei, nur eingebaute Node-Module |
| `bundle.js.sha256` | Prüfsumme, Ausgabe von `sha256sum bundle.js` |
| `host.json` | `{ "name", "port", "minNode", "version", "commit" }` |

`bundle.js` exportiert:

```js
module.exports = { name, version, init(ctx), handle(req), stop() }
// ctx = { dataDir, log }                       Daten nur in dataDir ablegen
// req = { method, path, query, headers, body }  body ist ein Buffer
// handle() liefert { status, headers, body }
// stop() ist optional: vor einem Update oder beim Stoppen, z. B. um Timer zu beenden
```

Das Panel setzt `global.__IPAD_HOST__ = true`, bevor es `bundle.js` lädt. Daran erkennt die App,
dass sie keinen eigenen Server starten soll. Jede App bekommt einen eigenen Server auf dem Port aus ihrer `host.json`.

### Beispiel-App Aufgabenliste

Die Aufgabenliste liegt in diesem Repo im Branch `aufgabenliste`, ohne gemeinsamen Verlauf mit `main`.
Jeder Push auf diesen Branch veröffentlicht ein Release. Die Releases dieses Repos (`v0.x.y`) gehören also
zur Aufgabenliste, nicht zum Panel. Deshalb lädt das Panel die Aufgabenliste, wenn du `cloud7too9/Server-Panel_iPad` anbindest.

## Updates

- Das Panel sucht beim Start und danach alle 30 Minuten nach neuen Releases.
- Startet eine neue Version nicht, läuft automatisch die alte weiter. Die kaputte Version
  installiert das Panel dann nicht mehr von selbst, nur noch auf Knopfdruck.
- Das Panel behält die aktuelle und die vorherige Version. **Zurück zu …** wechselt auf die vorherige;
  das automatische Update holt die neuere dann nicht sofort wieder.
- Die Daten einer App (`dataDir`) bleiben bei Updates und beim Zurückwechseln erhalten.
  **Entfernen** löscht sie.

## Einstellungen

Über Umgebungsvariablen. Die Standardwerte stehen in `backend/config.js` (danach neu bauen);
in der ausgelieferten `panel.js` im Abschnitt `// backend/config.js`, wo sie sich weiterhin direkt
ändern lassen – beim Ersetzen der Datei durch eine neue Version gehen solche Änderungen verloren.

| Variable | Standard | Bedeutung |
|---|---|---|
| `PANEL_PORT` | `3000` | Port der Oberfläche |
| `PANEL_BIND` | `127.0.0.1` | `127.0.0.1`: Oberfläche nur auf dem iPad; `0.0.0.0`: im ganzen WLAN |
| `PANEL_HOSTS` | – | weitere erlaubte Hostnamen, kommagetrennt |
| `PANEL_DATA` | `panel-data` neben `panel.js` (beim Start aus den Quellen: im Projektordner) | Ordner für Einstellungen und Daten; relative Angaben gelten ab dem Arbeitsverzeichnis |
| `PANEL_CHECK_MINUTES` | `30` | Abstand der Update-Suche, `0` = aus |

## Sicherheit

- Apps laufen im selben Prozess wie das Panel und dürfen alles, was Node.js Lab darf.
  **Nur Repos anbinden, denen du vertraust.**
- Die Oberfläche ist standardmäßig nur auf dem iPad selbst erreichbar. Wer sie über `PANEL_BIND`
  im WLAN freigibt, gibt jedem im WLAN die Möglichkeit, Code auf dem iPad zu installieren.
- Schutz gegen fremde Webseiten: Aktionen verlangen `Content-Type: application/json` (CSRF),
  und das Panel antwortet nur auf IP-Adressen und lokale Hostnamen (DNS-Rebinding).
- Ohne Anmeldung erlaubt GitHub 60 Anfragen pro Stunde. Eine Suche kostet eine Anfrage pro App.

## Entwickeln

Node 18 oder neuer. Einzige Abhängigkeit ist das Build-Werkzeug esbuild (nur zum Entwickeln, nicht in `dist/panel.js`).

```
npm install          # esbuild installieren (Version in package-lock.json festgelegt)
npm start            # Panel aus den Quellen, Oberfläche auf http://localhost:3000/
npm test             # Tests gegen die Quellen
npm run build        # dist/panel.js erzeugen
npm run test:dist    # bauen und die Tests gegen dist/panel.js ausführen, allein in einem leeren Ordner
```

Die Verhaltenstests starten das Panel als eigenen Prozess gegen einen nachgebauten GitHub-Server
und spielen Anbinden, Updates, Vorabversionen, kaputte Releases, Zurückwechseln und Neustart durch.
Daneben gibt es Tests für die einzelnen Module (`test/unit/`). Alle Tests arbeiten in temporären Ordnern.

`dist/panel.js` ist eingecheckt, damit die Datei für das iPad direkt im Repo liegt. Nicht von Hand
bearbeiten: nach Änderungen an den Quellen `npm run build` ausführen und die neue Datei mit committen.
Der Build ist reproduzierbar; die CI baut neu, bricht ab, wenn die eingecheckte Datei nicht dazu passt,
und führt beide Testläufe mit Node 18 aus.

### Aufbau

| Ordner | Inhalt |
|---|---|
| `backend/main.js` | Einstieg: Zustand laden, Panel-Server starten, Apps starten, Update-Suche |
| `backend/config.js` | Einstellungen und Grenzwerte |
| `backend/api/` | HTTP-Schnittstelle der Oberfläche (Router, Host-/CSRF-Prüfung, Ansicht der Apps) |
| `backend/core/actions/` | eine Aktion pro App zur Zeit (Warteschlange, Anzeige „läuft gerade“) |
| `backend/modules/` | Repos anbinden, Versionen installieren/wechseln/aktualisieren, Start/Stopp, Prüfung der Release-Dateien |
| `backend/infrastructure/` | Zustand in `state.json`, Dateien, GitHub, HTTP, Protokolle, laufende Apps |
| `backend/utils/`, `shared/` | Fehler, Zeit, gemeinsame Konstanten |
| `frontend/` | Oberfläche: `index.html`, `styles/`, Browser-Module; wird beim Start bzw. Build zu einer HTML-Seite zusammengesetzt |
| `scripts/` | Build (`build.js`, `frontend.js`) und isolierter Test der gebündelten Datei |
| `dist/panel.js` | erzeugte Datei für das iPad |
| `docs/` | Anforderungen, Architektur, Migrationsplan und -protokoll |
