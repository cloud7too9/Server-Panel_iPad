'use strict';

const { json } = require('./router');
const { hostAllowed } = require('./security');
const { readBody, send } = require('../infrastructure/network/http-helpers');
const { panelLog } = require('../infrastructure/logging/logger');
const { PanelError, errText } = require('../utils/errors');

// HTTP-Adapter für den Panel-Server: Host prüfen, Body lesen, Router aufrufen, Fehler als JSON
function createPanelHandler(router) {
  return function panelHandler(req, res) {
    if (!hostAllowed(req.headers.host)) {
      return send(res, 403, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Zugriff über diesen Hostnamen ist nicht erlaubt.');
    }
    readBody(req, res, function (body) {
      const url = new URL(req.url, 'http://localhost');
      router(req.method, url.pathname, req.headers, body).then(function (out) {
        send(res, out.status, out.headers, out.body);
      }, function (e) {
        if (!(e instanceof PanelError)) panelLog('Fehler: ' + (e && e.stack || e));
        const out = json(e instanceof PanelError ? e.status : 500, { error: errText(e) });
        send(res, out.status, out.headers, out.body);
      });
    });
  };
}

module.exports = { createPanelHandler: createPanelHandler };
