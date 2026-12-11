'use strict';

const http = require('http');

function createServer(handler) {
  return http.createServer(handler);
}

// App-Server lauschen immer im ganzen Netz (0.0.0.0)
function listen(server, port) {
  return new Promise(function (resolve, reject) {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', function () {
      server.removeListener('error', reject);
      resolve();
    });
  });
}

// Schließt den Server; wartet höchstens 3 s auf offene Verbindungen
function closeServer(server) {
  return new Promise(function (resolve) {
    const t = setTimeout(resolve, 3000);
    server.close(function () { clearTimeout(t); resolve(); });
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  });
}

module.exports = { createServer: createServer, listen: listen, closeServer: closeServer };
