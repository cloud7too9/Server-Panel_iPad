# Server-Panel für das iPad

Eine Oberfläche, mit der du Apps aus GitHub-Repos auf dem iPad betreibst:
Repo eintragen, das Panel lädt das neueste Release, startet die App und hält sie aktuell.

Das Panel ist eine einzelne Datei (`panel.js`) ohne Abhängigkeiten und läuft mit Node 18 in **Node.js Lab**.

## Auf dem iPad starten

1. `panel.js` in Node.js Lab öffnen und ausführen
2. In Safari `http://localhost:3000/` öffnen (z. B. in Split View neben Node.js Lab)

Das Panel legt neben `panel.js` den Ordner `panel-data/` an: Einstellungen, geladene Versionen
und die Daten der Apps. Beim nächsten Start laufen alle Apps wieder, die vorher liefen.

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

Über Umgebungsvariablen, oder direkt oben in `panel.js` ändern:

| Variable | Standard | Bedeutung |
|---|---|---|
| `PANEL_PORT` | `3000` | Port der Oberfläche |
| `PANEL_BIND` | `127.0.0.1` | `127.0.0.1`: Oberfläche nur auf dem iPad; `0.0.0.0`: im ganzen WLAN |
| `PANEL_HOSTS` | – | weitere erlaubte Hostnamen, kommagetrennt |
| `PANEL_DATA` | `panel-data` neben `panel.js` | Ordner für Einstellungen und Daten |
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

```
node panel.js      # Oberfläche auf http://localhost:3000/
npm test           # Tests (Node 18 oder neuer)
```

Die Tests starten das Panel als eigenen Prozess gegen einen nachgebauten GitHub-Server
und spielen Anbinden, Updates, Vorabversionen, kaputte Releases, Zurückwechseln und Neustart durch.
