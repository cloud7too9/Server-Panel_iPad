'use strict';

const http = require('http');
const https = require('https');
const { PANEL, MAX_DOWNLOAD } = require('../../config');

// HTTP-GET mit Weiterleitungen. Kein fetch: Das gibt es in Node.js Lab nicht.
function httpGet(url, headers, redirects) {
  redirects = redirects || 0;
  return new Promise(function (resolve, reject) {
    let u;
    try {
      u = new URL(url);
    } catch (e) {
      return reject(new Error('Ungültige Adresse: ' + url));
    }
    const lib = u.protocol === 'https:' ? https : u.protocol === 'http:' ? http : null;
    if (!lib) return reject(new Error('Nicht unterstützte Adresse: ' + url));

    const req = lib.get(u, { headers: Object.assign({ 'User-Agent': 'server-panel-ipad/' + PANEL.version }, headers) }, function (res) {
      if ([301, 302, 303, 307, 308].indexOf(res.statusCode) !== -1 && res.headers.location) {
        res.resume();
        if (redirects >= 5) return reject(new Error('Zu viele Weiterleitungen'));
        return resolve(httpGet(new URL(res.headers.location, u).toString(), headers, redirects + 1));
      }
      const chunks = [];
      let size = 0;
      res.on('data', function (c) {
        size += c.length;
        if (size > MAX_DOWNLOAD) req.destroy(new Error('Datei größer als 20 MB'));
        else chunks.push(c);
      });
      res.on('end', function () {
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) });
      });
      res.on('error', reject);
    });
    req.setTimeout(30000, function () { req.destroy(new Error('Zeitüberschreitung bei ' + u.host)); });
    req.on('error', reject);
  });
}

module.exports = { httpGet: httpGet };
