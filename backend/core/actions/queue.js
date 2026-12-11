'use strict';
/*
 * Pro App läuft immer nur eine Aktion gleichzeitig. Eigentümer von queues und busy;
 * beide Maps bleiben in dieser Datei.
 */

const queues = new Map();
const busy = new Map(); // App-ID → Beschreibung der laufenden Aktion

// Führt fn aus, sobald die vorige Aktion derselben ID fertig ist (auch wenn sie fehlschlug).
// Nie für dieselbe ID verschachtelt aufrufen: Die innere Aktion würde auf die äußere warten.
function exclusive(id, label, fn) {
  const prev = queues.get(id) || Promise.resolve();
  const run = prev.then(function () {
    busy.set(id, label);
    return fn();
  }).finally(function () {
    busy.delete(id);
  });
  queues.set(id, run.catch(function () {}));
  return run;
}

// Beschreibung der laufenden Aktion oder null
function getBusy(id) {
  return busy.get(id) || null;
}

module.exports = { exclusive: exclusive, getBusy: getBusy };
