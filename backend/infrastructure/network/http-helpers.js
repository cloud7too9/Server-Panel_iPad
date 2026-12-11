'use strict';

const { MAX_BODY } = require('../../config');

// Liest den Body einer Anfrage. Über MAX_BODY: Antwort 413, done wird nicht aufgerufen.
function readBody(req, res, done) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  req.on('data', function (c) {
    if (tooLarge) return;
    size += c.length;
    if (size > MAX_BODY) {
      tooLarge = true;
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', Connection: 'close' });
      res.end(JSON.stringify({ error: 'Anfrage größer als 1 MB' }));
    } else {
      chunks.push(c);
    }
  });
  req.on('end', function () {
    if (!tooLarge) done(Buffer.concat(chunks));
  });
}

function send(res, status, headers, body) {
  if (res.headersSent) return;
  if (body != null && typeof body !== 'string' && !Buffer.isBuffer(body) && !(body instanceof Uint8Array)) {
    body = JSON.stringify(body);
  }
  res.writeHead(status, headers || {});
  res.end(body == null ? '' : body);
}

module.exports = { readBody: readBody, send: send };
