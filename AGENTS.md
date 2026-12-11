# AGENTS.md – Server-Panel_iPad

## Auftrag
Refactoring des bestehenden iPad-Server-Panels (Phase 1). Modulare Quellen, unveränderte fachliche Funktionen, eine ausführbare JavaScript-Datei für Node.js Lab auf dem iPad. Keine Neuentwicklung. Sprache der Dokumentation: Deutsch; bestehende Code-Konventionen beibehalten.

## Verbindliche Arbeitsgrundlage
Vor Änderungen diese Dokumente lesen:

1. `docs/requirements/requirements-v1.md` – Anforderungen und Abgrenzung der Phase 1.
2. `docs/architecture/architecture-decisions.md` – alle bestätigten AE-01 bis AE-11, Vorrang bei Widersprüchen.
3. `docs/architecture/architecture-v1.md` – Zielstruktur und Grenzen.
4. `docs/architecture/module-interfaces-v1.md` – interne Schnittstellen.
5. `docs/analysis/migration-plan-v1.md` – Dateizuordnung, Reihenfolge, Prüfungen, Abnahme.
6. `docs/analysis/repository-analysis.md`, `docs/analysis/dependency-analysis.md`, `docs/analysis/identified-risks.md` – Ist-Zustand und Risiken.
7. `docs/contracts/repository-contract.md` – bestehender externer Vertrag (keine neuen Anforderungen einführen).

Bei Abweichungen zwischen Analyse und tatsächlichem Code: den Referenzstand prüfen, Abweichung dokumentieren. Bestätigte Entscheidungen gehen vor früheren Entwürfen; bei materiellen Konflikten nicht stillschweigend entscheiden. Quellcode und Tests sind die Referenz für bestehendes Verhalten, außer wo bestätigte Entscheidungen ausdrücklich eine Änderung erlauben.

## Arbeitsweise
- MIG-00 zuerst: aktuellen Git-Stand und Arbeitsbaum prüfen, Referenzcommit, Node-Version, Tests und Ergebnisse dokumentieren. Referenz der Planung ist `e8e219d93d2fdbac1b09607fc2a9145f25e65ce7` (main). Bei abweichendem Stand zuerst Unterschiede beurteilen. Keine fremden Änderungen überschreiben.
- Separaten Branch verwenden, empfohlen `refactor/modular-architecture`. Keine Änderungen an `main`, kein Merge oder Push ohne Auftrag. Keine destruktiven Git-Befehle.
- MIG-01 bis MIG-14 in Reihenfolge bearbeiten. Je Abschnitt die kleinste nötige Änderung, relevante Tests und bestehende Gesamttests durchführen. Bei Fehlern Ursache beheben, nicht Tests abschwächen. Wenn Baseline scheitert, Ergebnis dokumentieren und keine bestehende Regression als eigene Leistung ausgeben. Keine Folgeabschnitte als erledigt markieren, wenn ihre Voraussetzungen fehlen.
- Alten Einstiegspunkt während der Migration bei Bedarf temporär verwenden; in der Zielstruktur entfernen (AE-07). Tests auf neuen Einstiegspunkt umstellen; bisherige beobachtbare API und Funktionsergebnisse erhalten.
- Neue Hilfsfunktionen nur zur Kapselung, Auslagerung oder Verdrahtung bestehender Logik einführen. Keine zusätzlichen fachlichen Funktionen, keine Frameworks, keine TypeScript-Migration, keine neuen Laufzeitabhängigkeiten.
- Zustände nicht duplizieren; CommonJS-Module und App-Objektreferenzen gemäß Schnittstellen. Keine zyklischen Imports, keine verschachtelte Sperre für dieselbe App.
- JSDoc ist bestätigt, aber nachrangig; keine aufwendige Typisierung oder neue obligatorische Typprüfung als Blocker.
- Betriebsverzeichnisse dürfen angepasst werden (AE-11). Änderungen und ggf. notwendige Datenmigration ausdrücklich dokumentieren. Keine vorhandenen Nutzerdaten ohne Auftrag löschen oder überschreiben; die bestehende ausdrücklich ausgelöste Entfernen-Funktion bleibt unverändert. Tests ausschließlich mit temporären Datenverzeichnissen.
- Bekannte Risiken separat halten; keine stillschweigenden Bugfixes, Sicherheitsänderungen, neuen Vertragsprüfungen, Token-Funktionen, Clone-Funktionen oder Admin-Integration. Bei neu erkannten gravierenden Risiken oder notwendiger Abweichung aufzeigen und Entscheidung einholen, bevor betroffenes Verhalten geändert wird.
- Keine realen Tokens, Zugangsdaten, privaten App-Daten oder Betriebsdateien ins Repo aufnehmen. Für Tests Mock-GitHub verwenden. Nur vertrauenswürdige Test-Bundles laden.

## Build und Tests
Node 18+, CommonJS; eine `dist/panel.js` ohne zusätzliche Laufzeitdateien/-pakete. Frontend einbetten und als String an Router übergeben. Bundler ist nicht festgelegt: früh ein kleines technisches Experiment mit externem dynamischem `require`, `require.resolve`, `require.cache`, `__dirname`, Datenpfad, Testexporten und `__PANEL_NO_START__` durchführen. Build-Tooling als reine Entwicklungsabhängigkeit ist möglich; Auswahl begründen und reproduzierbar festhalten. Keine unnötige Eigenentwicklung eines Bundlers.

Zielbefehle: `npm start`, `npm test` (Quellen), `npm run build`, `npm run test:dist` (isoliertes Bundle). Beide Testläufe müssen bestehen. CI soll Build und beide Testläufe ausführen. Tests für die Auslieferung in einem temporären Verzeichnis nur mit der Bundle-Datei durchführen, damit versehentliche Abhängigkeit von Quellen erkannt wird. Praktischer iPad-Test ist eine separate manuelle Abnahme, nicht durch Desktop-Tests ersetzbar.

## Dokumentation und Abschluss
Je Abschnitt: MIG-ID, geänderte Dateien, Verhalten, Tests/Befehle und tatsächliche Ergebnisse, Abweichungen, offene Punkte und nächster Schritt dokumentieren (z. B. `docs/analysis/migration-log.md`; pro Abschnitt kurzer Eintrag). Wenn der Nutzer nur einen Abschnitt beauftragt, dort enden. Commit pro abgeschlossenem Abschnitt empfohlen, sofern im Arbeitsauftrag erlaubt. Nicht behaupten, einen Test ausgeführt zu haben, der nicht ausgeführt wurde.

Abschluss nur gemäß AK-01 bis AK-10 im Migrationsplan. Offene Entscheidungen zur technischen Umsetzung sind dort markiert; AE-01 bis AE-11 sind bestätigt. Phase 2 (Verträge) und Phase 3 (Erweiterungen) nicht beginnen, bevor der Nutzer sie beauftragt.
