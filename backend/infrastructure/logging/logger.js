'use strict';
/*
 * Protokoll im Arbeitsspeicher: pro App-ID (oder 'panel') die letzten LOG_LINES Zeilen.
 * Eigentümer der Protokolle; die Map bleibt in dieser Datei.
 */

const { LOG_LINES } = require('../../config');
const { clock } = require('../../utils/time');

const logs = new Map(); // App-ID oder 'panel' → Zeilen

function addLog(id, msg) {
  const line = '[' + clock(new Date()) + '] ' + msg;
  let lines = logs.get(id);
  if (!lines) logs.set(id, lines = []);
  lines.push(line);
  if (lines.length > LOG_LINES) lines.splice(0, lines.length - LOG_LINES);
  console.log((id === 'panel' ? '' : '[' + id + '] ') + line);
}

function panelLog(msg) {
  addLog('panel', msg);
}

// Kopie der Zeilen, leere Liste für unbekannte IDs
function getLogs(id) {
  return (logs.get(id) || []).slice();
}

function clearLogs(id) {
  logs.delete(id);
}

module.exports = { addLog: addLog, panelLog: panelLog, getLogs: getLogs, clearLogs: clearLogs };
