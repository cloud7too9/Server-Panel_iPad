// UI-Zustand im Browser. getState() liefert immer dasselbe, veränderliche Objekt.
//   apps       Apps aus /api/apps
//   panel      Infos aus /api/panel
//   sigs       Signatur je App-Karte: neu zeichnen nur bei Änderungen
//   openLogs   offene Protokolle (App-ID oder 'panel')
//   pending    laufende Aktionen aus der Oberfläche (App-ID → Text)
//   timer      Zeitgeber der nächsten Abfrage
//   pollError  zuletzt gemeldeter Fehler der Abfrage (nur einmal anzeigen)
var state = { apps: [], panel: null, sigs: {}, openLogs: {}, pending: {}, timer: null, pollError: null };

export function getState() {
  return state;
}
