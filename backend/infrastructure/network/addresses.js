'use strict';

const os = require('os');

// IPv4-Adressen dieses Geräts im WLAN/LAN
function lanAddresses() {
  const out = [];
  const ifs = os.networkInterfaces();
  Object.keys(ifs).forEach(function (name) {
    (ifs[name] || []).forEach(function (a) {
      if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push(a.address);
    });
  });
  return out;
}

module.exports = { lanAddresses: lanAddresses };
