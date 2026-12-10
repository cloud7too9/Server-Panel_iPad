# Aufgabenliste: Beispiel-App für das Server-Panel

Dieser Branch (`aufgabenliste`) enthält eine kleine Beispiel-App mit Frontend und Backend für das
[Server-Panel auf dem iPad](https://github.com/cloud7too9/Server-Panel_iPad).
Er hat keinen gemeinsamen Verlauf mit `main`, wo das Panel selbst liegt.

Die App ist eine Aufgabenliste. Sie zeigt, wie eine App aufgebaut sein muss, damit das Panel sie
anbinden und aktualisieren kann.

## Im Panel anbinden

Im Server-Panel unter **Repo anbinden** `cloud7too9/Server-Panel_iPad` eintragen. Das Panel lädt das
neueste Release, startet die Aufgabenliste auf Port 3001 und zeigt einen Link zum Öffnen.

## Neue Version veröffentlichen

Einfach auf den Branch `aufgabenliste` pushen. Der Workflow **Release** erledigt den Rest:

1. Er erhöht die Version in `package.json` um eine Patch-Stelle, z. B. `0.3.0` → `0.3.1`, und committet sie
   (lokal danach `git pull`, bevor du weiterarbeitest).
2. Er baut `bundle.js` und testet es.
3. Er veröffentlicht ein GitHub-Release mit `bundle.js`, `bundle.js.sha256` und `host.json`.

Im Panel dann **Aktualisieren** tippen. Mit **Automatisch aktualisieren** holt das Panel die neue Version
selbst (beim Start des Panels und alle 30 Minuten).

- **Vorabversion:** `[vorab]` in die erste Zeile der Commit-Nachricht schreiben, z. B. `Neue Filter [vorab]`.
  Dann bekommen nur Panels das Update, in denen die App auf den Kanal **Vorabversion** gestellt ist.
- **Größerer Sprung** (z. B. `0.3.1` → `0.4.0`): Version im eigenen Commit von Hand setzen, dann bleibt sie so.
- Reine Doku-Änderungen (`*.md`, `.gitignore`, `.github/`) lösen kein Release aus.

## Lokal entwickeln

```
node app.js
```

Dann `http://localhost:3001/` öffnen.

## Backend-Vertrag

`app.js` exportiert `{ name, version, init(ctx), handle(req), stop() }`:

- `ctx = { dataDir, log }`: Daten nur in `dataDir` ablegen
- `req = { method, path, query, headers, body }`
- `handle()` liefert `{ status, headers, body }`
- `stop()` ist optional: Das Panel ruft es vor einem Update oder beim Stoppen auf (Timer beenden usw.)
- `POST` und `PATCH` verlangen `Content-Type: application/json`, sonst kommt 415 (Schutz vor CSRF durch fremde Webseiten)

Ziel ist Node 18 ohne native Module. `fetch` gibt es auf dem iPad nicht, für HTTP-Anfragen das `https`-Modul nutzen.
