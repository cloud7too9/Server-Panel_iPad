# ipad-testapp

Test-App (Frontend und Backend) für den iPad-Host.

## Neue Version veröffentlichen

1. `version` in `package.json` erhöhen, z. B. `0.1.0` → `0.2.0`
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
