'use strict';
/*
 * Laufende Apps im Arbeitsspeicher. Eigentümer der running-Map; sie bleibt in dieser Datei.
 * Ob eine App laufen soll (wantRunning), entscheidet nicht die Runtime.
 */

const running = new Map(); // App-ID → { mod, server, file }

function isRunning(id) {
  return running.has(id);
}

function getRunning(id) {
  return running.get(id) || null;
}

function registerRunning(id, runtime) {
  running.set(id, runtime);
}

function unregisterRunning(id) {
  running.delete(id);
}

module.exports = {
  isRunning: isRunning,
  getRunning: getRunning,
  registerRunning: registerRunning,
  unregisterRunning: unregisterRunning
};
