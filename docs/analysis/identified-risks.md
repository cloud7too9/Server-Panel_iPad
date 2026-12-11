# Identifizierte Risiken – statische Analyse

Risikobewertungen sind vorläufige Einschätzungen, keine durch Laufzeittests bestätigten Fehler. Bestehende IDs R-01–R-15 bleiben erhalten. Nicht Teil des reinen Refactorings: diese Risiken beheben. Bei konkreter Blockade oder Sicherheitsgefahr Rücksprache und separat dokumentieren.

| ID | Bereich | Feststellung | Relevanz | Spätere Behandlung |
|---|---|---|---|---|
| R-01 | Runtime | Alle Apps teilen Prozess und Node-Rechte, keine echte Isolation. Unbehandelte Fehler, blockierende Arbeit oder App-Code können das Panel beeinflussen. | Hoch | Isolation/Vertrauensgrenze untersuchen. |
| R-02 | Sicherheit | Keine eigene Authentifizierung; Freigabe über LAN ermöglicht Verwaltungsaktionen für erreichbare Clients. Host-/CSRF-Schutz ersetzt keine Authentifizierung. | Hoch | Zugriffskontrolle, sichere Bind-Vorgaben prüfen. |
| R-03 | Update | Start von init und HTTP-Server ist keine vollständige Funktionsprüfung. Bei gestoppter App wird Update ohne Start aktiviert. | Hoch | Health-Vertrag und Update-Strategie definieren. |
| R-04 | Daten | App-Daten werden beim Rollback nicht zurückgesetzt; Schemaänderung kann alte Version inkompatibel machen. | Hoch | Datenmigration/Backup-Vertrag. |
| R-05 | Ports | Queue pro App schützt nicht vor parallelen Portreservierungen zwischen Apps; Listen kann scheitern. | Mittel | Globale Portreservierung untersuchen. |
| R-06 | Queue | PATCH-Konfiguration außerhalb der App-Queue; konkurrierende Aktionen möglich. | Mittel | Serialisierung separat planen. |
| R-07 | Timeout | Promise.race beendet nicht die laufende App-Funktion. Synchron blockierender Code verhindert Timer-Ausführung. | Mittel | Abbruchkonzept/Isolation. |
| R-08 | Runtime | stop optional; laufende Timer/Ressourcen können fortbestehen. | Mittel | Stop-Vertrag verbessern. |
| R-09 | Versionsvergleich | Vergleicht nur drei Zifferngruppen; keine vollständige SemVer-/Prerelease-Logik. | Mittel | Vergleichsregeln in Phase 2/3 festlegen. |
| R-10 | IDs | Normalisierte IDs können bei verschiedenen Repo-Namen kollidieren. | Mittel | ID-Schema/Migration planen. |
| R-11 | Logging | Logs nur im Arbeitsspeicher, gehen beim Neustart verloren. | Niedrig | Persistenz bei Bedarf. |
| R-12 | Queue | Abgeschlossene Promise-Einträge bleiben in queues. | Niedrig | Aufräumen separat testen. |
| R-13 | Token (zukünftig) | httpGet reicht Header über Redirects weiter; spätere Auth-Header dürfen nicht an fremde Hosts gelangen. Heute keine Token-Authentifizierung. | Hoch | Redirect-/Credential-Schutz vor Token-Integration. |
| R-14 | Vertrag | Nicht alle dokumentierten Manifest-/Export-Eigenschaften werden validiert. | Mittel | Formale Validierungsregeln in Phase 2. |
| R-15 | Rollback | switchTo kann melden, alte Version laufe weiter, obwohl deren Start ebenfalls scheiterte. | Mittel | Fehlerzustände und Meldungen separat verbessern. |

## Spezifische Migrationsrisiken
| ID | Risiko | Absicherung in Phase 1 |
|---|---|---|
| MR-01 | Bundler verändert dynamisches require/resolve/cache. | Früher technischer Spike und isolierter Bundle-Test mit externer App; Update/Restart/Rollback prüfen. |
| MR-02 | __dirname/CWD oder AE-11 ändern Datenpfad unbemerkt. | Expliziter Basis-Pfad, PANEL_DATA, Start aus anderem CWD; Datenpfad und Migrationsbedarf dokumentieren. |
| MR-03 | State-Neuzuweisung erzeugt alte Referenz; doppelte Maps. | Kein State-Export, genau ein Eigentümer je Zustand, Reload-/Referenztest. |
| MR-04 | Doppelte withApp-Sperre blockiert eigene Aktion. | Lock-Grenzen festhalten, bestehende Queue-Abläufe testen. |
| MR-05 | Extrahierte Validatoren ändern Fehlerreihenfolge oder Anforderungen. | Ist-Verhalten und Fehlerstatus/Meldungen testen; keine Schema-Erweiterung. |
| MR-06 | Frontend-Auslagerung verändert Rendering, HTML-Inline-Escaping oder Polling. | Browser-Syntax/Smoke-Test, UI-Abnahme, identisches Verhalten. |
| MR-07 | Entfernen der Root-panel.js bricht Tests/Skripte. | Neuer Einstieg und Testziel parametrisieren, Test-Guard und Exporte erhalten. |
| MR-08 | Tests greifen auf echte Nutzerdaten oder echte Repositories zu. | Temporäres PANEL_DATA, Fake-GitHub, keine realen Tokens. |

Die Migrationsrisiken sind Arbeitsprüfungen, keine neu bestätigten Architekturentscheidungen. Weitere neu erkannte Risiken in Migrationslog aufnehmen. Sicherheitskritische Befunde dürfen nicht verschwiegen werden; keine unautorisierte Ausweitung des Refactoring-Umfangs.
