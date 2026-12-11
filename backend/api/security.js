'use strict';

const net = require('net');
const { PANEL_HOSTS } = require('../config');
const { PanelError } = require('../utils/errors');

// Schutz gegen DNS-Rebinding: Eine fremde Webseite könnte ihren Namen auf die
// Adresse des iPads zeigen lassen. Erlaubt sind daher nur IP-Adressen und lokale Namen.
function hostAllowed(hostHeader) {
  if (!hostHeader) return false;
  let host = String(hostHeader).toLowerCase();
  if (host[0] === '[') host = host.slice(1, host.indexOf(']'));
  else host = host.replace(/:\d+$/, '');
  if (net.isIP(host)) return true;
  if (host === 'localhost' || host.indexOf('.') === -1) return true;
  if (/\.(local|localhost|lan|home\.arpa|fritz\.box)$/.test(host)) return true;
  return PANEL_HOSTS.indexOf(host) !== -1;
}

// Schutz gegen CSRF: application/json erzwingt beim Browser eine Rückfrage (Preflight),
// die das Panel nicht beantwortet. Fremde Seiten kommen so nicht durch.
function parseJsonBody(headers, body) {
  const type = String(headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new PanelError(415, 'Content-Type muss application/json sein');
  if (!body.length) return {};
  let data;
  try {
    data = JSON.parse(body.toString('utf8'));
  } catch (e) {
    throw new PanelError(400, 'Ungültiges JSON');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new PanelError(400, 'JSON-Objekt erwartet');
  return data;
}

module.exports = { hostAllowed: hostAllowed, parseJsonBody: parseJsonBody };
