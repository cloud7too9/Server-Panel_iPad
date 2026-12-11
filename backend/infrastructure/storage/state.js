'use strict';
/*
 * Gespeicherter Zustand (state.json). Eigentümer von state; der Zustand selbst wird nicht
 * exportiert, weil loadState ihn neu zuweist.
 *
 * Die App-Objekte sind gemeinsame, veränderliche Referenzen (AE-03): Wer eine App ändert,
 * ruft danach saveState() auf. registerApp/unregisterApp speichern nicht selbst.
 */

const fs = require('fs');
const path = require('path');
const { DATA_DIR, STATE_FILE } = require('../../config');
const { writeAtomic } = require('../filesystem/atomic');
const { panelLog } = require('../logging/logger');
const { errText } = require('../../utils/errors');

let state = { apps: [] };

function loadState() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  let text;
  try {
    text = fs.readFileSync(STATE_FILE, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return;
    throw e;
  }
  try {
    state = JSON.parse(text);
    if (!Array.isArray(state.apps)) throw new Error('apps fehlt');
  } catch (e) {
    // Kaputte Datei beiseitelegen statt das Panel nicht starten zu lassen.
    // Die Daten der Apps bleiben erhalten und werden beim erneuten Anbinden weiterverwendet.
    const backup = STATE_FILE + '.kaputt-' + Date.now();
    fs.renameSync(STATE_FILE, backup);
    state = { apps: [] };
    panelLog('Einstellungen waren beschädigt (' + errText(e) + '), gesichert als ' + path.basename(backup) + '. Bitte Repos neu anbinden.');
  }
}

function saveState() {
  writeAtomic(STATE_FILE, JSON.stringify(state, null, 2));
}

// Neue Liste, aber dieselben App-Objekte
function getApps() {
  return state.apps.slice();
}

function findApp(id) {
  return state.apps.find(function (a) { return a.id === id; }) || null;
}

function registerApp(app) {
  state.apps.push(app);
}

function unregisterApp(id) {
  const app = findApp(id);
  state.apps = state.apps.filter(function (a) { return a !== app; });
}

module.exports = {
  loadState: loadState,
  saveState: saveState,
  getApps: getApps,
  findApp: findApp,
  registerApp: registerApp,
  unregisterApp: unregisterApp
};
