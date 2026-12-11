# Repository-Vertrag – bestehender Stand

Dokumentiert den aktuellen Vertrag als Refactoring-Referenz, nicht den künftig formalisierten Vertrag. Quelle: README und panel.js des Referenzcommits (siehe Repository-Analyse).

## Repository und Releases
- Öffentliches GitHub-Repository; Eingabe `owner/repo` oder GitHub-Link (kein Clone).
- GitHub-API `/repos/<owner>/<repo>/releases?per_page=30`; erstes geeignetes Release der Antwort, Entwürfe überspringen, Vorabversionen nur Kanal `vorab`.
- Pflicht-Assets je Release:

| Datei | Inhalt |
|---|---|
| `bundle.js` | CommonJS-App in einer Datei, nur eingebaute Node-Module laut dokumentiertem Vertrag. |
| `bundle.js.sha256` | SHA-256-Prüfsumme, Format wie `sha256sum bundle.js`. |
| `host.json` | Manifest mit name, port, minNode, version, commit. |

Beispiel `host.json`:
```json
{"name":"Beispiel-App","port":3001,"minNode":18,"version":"1.0.0","commit":"abc123"}
```

## App-Modul
```js
module.exports = {
  name: 'Beispiel-App',
  version: '1.0.0',
  init(ctx) { /* Initialisierung */ },
  handle(req) { return {status:200, headers:{'Content-Type':'text/plain'}, body:'OK'}; },
  stop() { /* Timer und andere Ressourcen beenden */ }
};
```
`init(ctx)` erhält `{dataDir, log}`; Daten nur in `dataDir` ablegen, `log(message)` zur Panel-Protokollierung. `handle(req)` erhält `{method,path,query,headers,body}` (`body` ist Buffer), liefert `{status,headers,body}`, synchron oder Promise. `stop()` optional, sollte laufende Aktivitäten beenden. Panel setzt `global.__IPAD_HOST__` vor dem Laden; App startet dann keinen eigenen Server. Das Panel erzeugt App-HTTP-Server auf Manifest-Port. Alle Apps teilen Node-Prozess und dessen Rechte; Vertrag ist keine Sandbox. Nur vertrauenswürdige Apps anbinden.

## Tatsächlich erzwungene Prüfungen
| Prüfung | Ist-Verhalten |
|---|---|
| Pflicht-Assets | Alle drei müssen im Release vorhanden sein. |
| Prüfsumme | Erstes Whitespace-Token der SHA-Datei, lowercase, gegen berechnetes SHA-256; Fehler 422. Kein Signatur-/Authentizitätsnachweis. |
| Manifest | JSON-Parsing (422 bei Syntaxfehler); Port ganzzahlig 1024–65535 (422), nicht Panel-Port und nicht Port einer anderen aktuell installierten App (409). |
| Node-Version | `Number(host.minNode || 0)` mit Node-Major vergleichen; zu alte Version 422. |
| Bundle | Native require; Fehler 500; `init` und `handle` müssen Funktionen sein. |
| Start | init max. 20 s, HTTP-Port muss geöffnet werden können; Startfehler führt beim Update laufwilliger Apps zum Rollback-Versuch. |
| HTTP-Handling | Body max. 1 MB, handle max. 30 s, Rückgabe muss ganzzahligen status besitzen. |
| Stop | stop optional; max. 5 s; fehlende Funktion / Fehler wird protokolliert. |

Nicht vollständig validiert: Manifest-Objekttyp, Name/Version/Commit, minNode-Format, Modulname/-version, externe Abhängigkeiten, Übereinstimmung Release-Tag/Manifest/Export, fachliche Health-Prüfung. Name fällt auf App-ID zurück, Version wird aus Release-Tag abgeleitet. Keine strengere Prüfung in Phase 1 hinzufügen.

## Daten und Versionswechsel
- App-Datenverzeichnis bleibt zwischen Versionen gleich. Installierte Dateien: bundle.js, host.json; Prüfsumme wird vor Installation geprüft, nicht als Datei aufbewahrt.
- Aktuelle und vorherige Version bleiben nach erfolgreichem Wechsel erhalten. Fehlerhafte neue Version bei Startfehler kann entfernt und für automatische Updates gesperrt werden. Manueller Rollback unterdrückt automatischen Rückwechsel auf eben verlassene Version.
- Entfernen der App löscht deren Daten ausdrücklich. Rollback ist kein Datenrollback, keine Garantie für Schema-Kompatibilität.

## Späterer Vertragsumfang
Allgemeiner Anbindungsvertrag verpflichtend, zusätzlicher Admin-Integrationsvertrag nur für Apps mit eigener Admin-UI. Genaue Vertragsversionen, Authentifizierung, Datenmigration und Health-Schnittstelle sind nicht festgelegt. Diese Datei nicht als Auftrag für neue Features interpretieren.
