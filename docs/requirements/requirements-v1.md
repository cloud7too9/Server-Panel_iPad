# Anforderungen – V1

Stand: 11.12.2026. Projekt Server-Panel_iPad. Grundlage: Anforderungssammlung und nachfolgende Architekturentscheidungen.

## Ziel und Betriebsumgebung
Das iPad hostet mehrere Backends über Node Lab (Node.js Lab). Die App muss im Vordergrund bleiben, damit das Hosting weiterläuft. Der integrierte Browser soll die zentrale Verwaltungsoberfläche anzeigen. Das iPad ist Host und Verwaltungsgerät. Hintergrundbetrieb bei gesperrtem Bildschirm ist nicht zugesichert. Raspberry Pi, Domain und PWA sind nicht Teil dieses Panel-Refactorings.

## Anforderungen
| ID | Anforderung | Ist-Zustand / spätere Arbeit |
|---|---|---|
| ANF-01 | Repositories klonen/anbinden: GitHub-Nutzername eingeben und für weitere Anbindungen als vorbelegten, änderbaren Platzhalter speichern; Repository-Bezeichnung erfassen; Lese-Zugriffstoken erfassen; Adresse `owner/repo` zusammensetzen. | Release-basierte Anbindung vorhanden; kein vollständiger Clone, kein Token, keine Owner-Vorbelegung. In Phase 3 klären, ob vollständiges Klonen statt Release-Download tatsächlich benötigt wird. |
| ANF-02 | Neue Releases suchen, neue Version laden, Funktionsfähigkeit prüfen, bei Fehlschlag vorherige Version laden. | Manuelle/automatische Suche, Download, Startprüfung und Rollback vorhanden. Weitergehende Funktionsprüfung und Datenkompatibilität noch offen. |
| ANF-03 | Backend-eigene Admin-Oberfläche über zusätzlichen Integrationsvertrag in zentrale iPad-Server-Oberfläche einbinden. | Nicht implementiert. Bedingt verpflichtender Vertrag nur bei vorhandener Admin-UI. |
| ANF-04 | Klare verbindliche Verträge und Voraussetzungen für die Anbindung definieren. | Bestehender Bundle-/Manifest-Vertrag vorhanden; formale Weiterentwicklung in Phase 2. |

## Phasen
1. Refactoring: bestehendes Verhalten modularisieren. Erhalt von HTTP-API, Laufzeitmodell, Versionslogik und bestehendem externem Vertrag. Alte Startdatei entfällt am Ziel (AE-07), Betriebsverzeichnisse dürfen angepasst werden (AE-11). Keine zusätzlichen Features. Bestehende Daten nicht ohne Auftrag löschen.
2. Verträge: allgemeinen Anbindungsvertrag und bedingten Admin-Integrationsvertrag ausarbeiten; genaue Prüfregeln und Fehlerfälle definieren. Keine Umsetzung ohne gesonderten Auftrag.
3. Funktionale Erweiterung: fehlende Anforderungen umsetzen, insbesondere Authentifizierung bei privaten Repos, Owner-Vorbelegung, Entscheidung zu Clone/Release, Admin-Integration und erweiterte Health-Prüfung.

## Offene fachliche Fragen (nicht in Phase 1 entscheiden)
- Ob vollständiges Git-Klonen nötig ist; aktuelle Release-basierte Bereitstellung bleibt während Phase 1.
- Token-Speicherung, Berechtigungsumfang und Umgang mit Weiterleitungen.
- Auslöser, Prüftiefe und Erfolgskriterien zukünftiger Updates; bestehendes Intervall zunächst unverändert.
- Vertragsversionierung, Admin-Integration, Datenmigration bei App-Updates, weitergehende Isolation/Sicherheit.

Die bereits bestätigten Architekturentscheidungen stehen in `../architecture/architecture-decisions.md`. Die hier genannten zukünftigen Anforderungen sind kein Auftrag zur Implementierung in Phase 1.
