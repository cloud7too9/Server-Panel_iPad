# ipad-testapp

Test-App (Frontend und Backend) für den iPad-Host.

## Versionsnummer

Jeder Push auf `main` erhöht die Version in `package.json` automatisch um eine Patch-Stelle,
z. B. `0.3.0` → `0.3.1` (Workflow **Version erhöhen**). Die Action committet die neue Version
selbst; lokal danach `git pull`, bevor du weiterarbeitest.

- Größerer Sprung (z. B. `0.3.1` → `0.4.0`): Version im eigenen Commit von Hand setzen, dann erhöht die Action nichts.
- Reine Doku-Änderungen (`*.md`, `.gitignore`, `.github/`) erhöhen die Version nicht.

## Neue Version veröffentlichen

1. Änderungen auf `main` pushen und warten, bis **Version erhöhen** durchgelaufen ist
2. **Actions → Release → Run workflow**
3. Auf dem iPad den Launcher neu starten: Er lädt die neue Version und startet sie

## Lokal entwickeln

```
node app.js
```

Dann `http://localhost:3001/` öffnen.

## Backend-Vertrag

`app.js` exportiert `{ name, version, init(ctx), handle(req) }`:

- `ctx = { dataDir, log }`: Daten nur in `dataDir` ablegen
- `req = { method, path, query, headers, body }`
- `handle()` liefert `{ status, headers, body }`
- `POST` und `PATCH` verlangen `Content-Type: application/json`, sonst kommt 415 (Schutz vor CSRF durch fremde Webseiten)

Ziel ist Node 18 ohne native Module. `fetch` gibt es auf dem iPad nicht, für HTTP-Anfragen das `https`-Modul nutzen.
