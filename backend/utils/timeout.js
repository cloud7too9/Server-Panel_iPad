'use strict';

// Lehnt ab, wenn promise nicht innerhalb von ms antwortet. Bricht die Arbeit selbst nicht ab.
function withTimeout(promise, ms, what) {
  let timer;
  const timeout = new Promise(function (resolve, reject) {
    timer = setTimeout(function () { reject(new Error(what + ' hat nach ' + Math.round(ms / 1000) + ' s nicht geantwortet')); }, ms);
  });
  return Promise.race([promise, timeout]).finally(function () { clearTimeout(timer); });
}

module.exports = { withTimeout: withTimeout };
