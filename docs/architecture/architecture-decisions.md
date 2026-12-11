# Architekturentscheidungen – bestätigt

Stand: 11.12.2026. Alle elf Entscheidungen wurden im Planungsgespräch bestätigt. Bei Widersprüchen mit älteren Entwürfen gilt diese Datei.

| ID | Entscheidung | Konsequenz / Begründung |
|---|---|---|
| AE-01 | JavaScript und CommonJS beibehalten. | Bestehenden Node-18-Code nutzen; kein TypeScript- oder Framework-Wechsel. Browser-Code darf intern gebündelt werden. |
| AE-02 | Eindeutige Zustandsverantwortung. | Storage: `state`; Runtime: `running`; Logging: `logs`; Actions: `queues`, `busy`; Frontend: UI-Zustand. Keine exportierten Backend-Maps. |
| AE-03 | Veränderbare App-Objekte in Phase 1 beibehalten. | `getApps()` liefert flache Kopie der Liste, enthaltene App-Objekte sind gemeinsame Referenzen. Persistierung explizit wie bisher. |
| AE-04 | Zentraler Frontend-Controller. | Darstellung, Aktionen, Polling über injizierte Callbacks verbinden; keine zyklischen Imports. |
| AE-05 | Prüfkontext an Vertragsmodul übergeben. | Validatoren greifen nicht direkt auf Storage/Runtime zu. Portkontext enthält Port, ID und Name, um bestehende Fehlertexte zu erhalten. |
| AE-06 | Ein-Datei-Auslieferung mittels Bundling. | `dist/panel.js` ist eigenständig, eingebettetes Frontend, keine zusätzlichen Laufzeitabhängigkeiten. Native dynamische Modulzugriffe erhalten. |
| AE-07 | Variante B: Alten Einstiegspunkt ersetzen. | Root-`panel.js` entfällt in Zielstruktur; `backend/main.js` ist neuer Quell-Einstieg. Temporärer Übergang während der Migration zulässig. Tests und Skripte umstellen. |
| AE-08 | Gemeinsame Datentypen mittels JSDoc dokumentieren. | Bestätigt, niedrige Priorität; keine Blockade des Refactorings, keine neue Pflicht-Typprüfung. |
| AE-09 | Variante B: Frontend-HTML von außen an Router übergeben. | Router erhält fertigen HTML-String, kennt weder Dateisystem noch Build-Herkunft; Tests können Test-HTML injizieren. |
| AE-10 | Quellcode und Bundle getrennt testen. | Dieselben Verhaltenstests nach Möglichkeit gegen beide Zielarten; Bundle zusätzlich isoliert testen. iPad-Abnahme separat. |
| AE-11 | Betriebsverzeichnisse dürfen angepasst werden. | Kein Zwang zur alten Pfadstruktur. Codex darf begründete Struktur wählen, muss Pfade zentralisieren, Datenverlust vermeiden und Änderungen/Migrationsbedarf dokumentieren. |

## Technische Ausgestaltung (noch zu verifizieren, keine offenen AE)
- Bundler und Browser-Build-Methode: nicht festgelegt. Auswahl nach kleinem technischen Experiment, Ergebnisse dokumentieren.
- Datenpfade: genaue Betriebsstruktur noch nicht festgelegt; `PANEL_DATA` als expliziter Override erhalten. Relative Referenzen in Versionseinträgen und Umzug/Start von anderer CWD berücksichtigen.
- Node.js Lab: praktische Ausführung, integrierter Browser und Cache-Verhalten auf dem iPad manuell prüfen.

Die Präzisierungen zu internen Dateiexporten, Build-Adapter und Tests im Migrationsplan konkretisieren diese Entscheidungen; sie sind keine zusätzlichen vom Nutzer separat bestätigten Architekturentscheidungen. Notwendige Abweichungen von AE-01 bis AE-11 nicht ohne Rücksprache umsetzen.
