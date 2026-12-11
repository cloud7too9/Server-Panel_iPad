'use strict';
/*
 * Server-Panel für das iPad
 *
 * Bindet GitHub-Repos über eine Oberfläche an, lädt deren Releases, startet die Apps
 * und hält sie aktuell. Eine Datei, keine Abhängigkeiten, Ziel: Node 18 (Node.js Lab).
 *
 * Start:  node panel.js   →  http://localhost:3000/
 *
 * Ein App-Repo braucht GitHub-Releases mit diesen Dateien:
 *   bundle.js          die App in einer Datei (nur eingebaute Node-Module)
 *   bundle.js.sha256   Prüfsumme (Ausgabe von sha256sum)
 *   host.json          { name, port, minNode, version, commit }
 *
 * Vertrag von bundle.js (Beispiel: Branch aufgabenliste in github.com/cloud7too9/Server-Panel_iPad):
 *   module.exports = { name, version, init(ctx), handle(req), stop() }
 *   ctx = { dataDir, log }               stop() ist optional
 *   req = { method, path, query, headers, body (Buffer) }
 *   handle() liefert { status, headers, body }
 *
 * Alle Apps laufen im selben Node-Prozess wie das Panel, jede mit eigenem Server auf
 * dem Port aus ihrer host.json.
 */

const http = require('http');

// ===================================================================== Einstellungen

// Übergang während der Migration (MIG-01 bis MIG-12): ausgelagerte Teile kommen aus backend/ und shared/
const {
  PANEL, PANEL_PORT, PANEL_BIND, DATA_DIR, CHECK_MINUTES
} = require('./backend/config');
const { errText } = require('./backend/utils/errors');
const { addLog, panelLog } = require('./backend/infrastructure/logging/logger');
const { lanAddresses } = require('./backend/infrastructure/network/addresses');
const { loadState, getApps } = require('./backend/infrastructure/storage/state');
const { startApp } = require('./backend/modules/services/lifecycle');
const { withApp } = require('./backend/core/actions/execute');
const { isNewer } = require('./backend/modules/versions/compare');
const { autoCheck } = require('./backend/modules/versions/scheduler');
const { parseRepo, repoId } = require('./backend/modules/repositories/identity');
const { hostAllowed } = require('./backend/api/security');
const { createPanelRouter } = require('./backend/api/router');
const { createPanelHandler } = require('./backend/api/handler');
const { frontendHtml } = require('./backend/start-context');

// Apps prüfen das und starten dann keinen eigenen Server
global.__IPAD_HOST__ = true;

// ===================================================================== Start

function main() {
  loadState();

  // Ein Fehler in einer App soll nicht das ganze Panel beenden
  process.on('uncaughtException', function (e) {
    panelLog('Unbehandelter Fehler, Panel läuft weiter: ' + (e && e.stack || e));
  });
  process.on('unhandledRejection', function (e) {
    panelLog('Unbehandelter Fehler, Panel läuft weiter: ' + (e && e.stack || e));
  });

  const server = http.createServer(createPanelHandler(createPanelRouter(frontendHtml())));
  server.on('error', function (e) {
    panelLog(e.code === 'EADDRINUSE'
      ? 'Port ' + PANEL_PORT + ' ist belegt. Läuft das Panel schon?'
      : 'Serverfehler: ' + errText(e));
    if (e.code === 'EADDRINUSE') process.exit(1);
  });
  server.listen(PANEL_PORT, PANEL_BIND, function () {
    panelLog(PANEL.name + ' ' + PANEL.version + ' läuft, Daten in ' + DATA_DIR);
    panelLog('Öffnen: http://localhost:' + PANEL_PORT + '/');
    if (PANEL_BIND !== '127.0.0.1' && PANEL_BIND !== 'localhost') {
      lanAddresses().forEach(function (ip) { panelLog('Im WLAN: http://' + ip + ':' + PANEL_PORT + '/'); });
    }
  });

  // Apps starten, die beim letzten Mal liefen; danach nach Updates suchen
  const starts = getApps().filter(function (a) { return a.wantRunning; }).map(function (a) {
    return withApp(a.id, 'Startet …', startApp).catch(function (e) {
      addLog(a.id, 'Start fehlgeschlagen: ' + errText(e));
    });
  });
  Promise.all(starts).then(function () {
    if (CHECK_MINUTES > 0) {
      autoCheck();
      setInterval(autoCheck, CHECK_MINUTES * 60 * 1000);
    }
  });
}

// Tests setzen global.__PANEL_NO_START__, um nur die Hilfsfunktionen zu laden
if (!global.__PANEL_NO_START__) main();

module.exports = { parseRepo: parseRepo, repoId: repoId, isNewer: isNewer, hostAllowed: hostAllowed };
