'use strict';

const { readBody, send } = require('../network/http-helpers');
const { addLog } = require('../logging/logger');
const { errText } = require('../../utils/errors');
const { withTimeout } = require('../../utils/timeout');

// HTTP-Anfrage an eine App: in { method, path, query, headers, body } umwandeln, handle() aufrufen
function appHandler(id, mod) {
  return function (req, res) {
    readBody(req, res, function (body) {
      const url = new URL(req.url, 'http://localhost');
      const query = {};
      url.searchParams.forEach(function (v, k) { query[k] = v; });
      const call = Promise.resolve().then(function () {
        return mod.handle({ method: req.method, path: url.pathname, query: query, headers: req.headers, body: body });
      });
      withTimeout(call, 30000, 'handle()').then(function (out) {
        if (!out || !Number.isInteger(out.status)) throw new Error('handle() hat keine gültige Antwort geliefert');
        send(res, out.status, out.headers, out.body);
      }).catch(function (e) {
        addLog(id, 'Fehler bei ' + req.method + ' ' + url.pathname + ': ' + errText(e));
        send(res, 500, { 'Content-Type': 'application/json; charset=utf-8' }, JSON.stringify({ error: 'Interner Fehler' }));
      });
    });
  };
}

module.exports = { appHandler: appHandler };
