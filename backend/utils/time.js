'use strict';

// Uhrzeit als "HH:MM:SS"
function clock(d) {
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (n) { return String(n).padStart(2, '0'); }).join(':');
}

module.exports = { clock: clock };
