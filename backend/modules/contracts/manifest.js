'use strict';
/*
 * host.json eines Releases. Prüft nur, was das Panel bisher prüft (keine Schema-Prüfung).
 */

const { PanelError } = require('../../utils/errors');

function parseManifest(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new PanelError(422, 'host.json ist kein gültiges JSON');
  }
}

// context: { appId, panelPort, nodeMajor, occupiedPorts: [{ port, appId, name }] }
// occupiedPorts sind die Ports der installierten Apps; die eigene App (appId) zählt nicht.
function validateManifest(host, context) {
  const port = host.port;
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new PanelError(422, 'host.json: port fehlt oder ist ungültig');
  if (port === context.panelPort) throw new PanelError(409, 'Port ' + port + ' benutzt das Panel selbst');
  const other = context.occupiedPorts.find(function (o) { return o.appId !== context.appId && o.port === port; });
  if (other) throw new PanelError(409, 'Port ' + port + ' ist schon von ' + other.name + ' belegt');
  const minNode = Number(host.minNode || 0);
  if (minNode && context.nodeMajor < minNode) throw new PanelError(422, 'Die App braucht Node ' + minNode + ', hier läuft Node ' + context.nodeMajor);
}

module.exports = { parseManifest: parseManifest, validateManifest: validateManifest };
