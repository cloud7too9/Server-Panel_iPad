'use strict';
/*
 * Suche, Update und Zurückwechseln für eine App. Sperrt nicht selbst: Der Aufrufer
 * führt diese Funktionen in withApp aus.
 */

const { isNewer } = require('./compare');
const { install } = require('./installer');
const { switchTo } = require('./switcher');
const { latestRelease } = require('../../infrastructure/git/releases');
const { saveState } = require('../../infrastructure/storage/state');
const { REQUIRED_ASSETS } = require('../../../shared/contracts/constants');
const { PanelError } = require('../../utils/errors');

function noReleaseText(app) {
  return 'Kein Release ' + (app.channel === 'vorab' ? '' : '(ohne Vorabversionen) ') +
    'mit ' + REQUIRED_ASSETS.join(', ') + ' gefunden';
}

async function checkApp(app) {
  app.lastCheck = new Date().toISOString();
  const rel = await latestRelease(app);
  app.latest = rel;
  saveState();
  return rel;
}

async function updateApp(app) {
  const rel = await checkApp(app);
  if (!rel) throw new PanelError(404, noReleaseText(app));
  if (app.current && !isNewer(rel.version, app.current.version)) return 'Schon aktuell (' + app.current.version + ')';
  await switchTo(app, await install(app, rel), 'Update', true);
  app.skipVersion = null;
  app.skipReason = null;
  return 'Aktualisiert auf ' + app.current.version;
}

async function rollbackApp(app) {
  if (!app.previous) throw new PanelError(409, 'Keine vorherige Version vorhanden');
  const from = app.current;
  await switchTo(app, app.previous, 'Zurück', false);
  // Sonst würde das automatische Update gleich wieder die neuere Version holen
  if (from) {
    app.skipVersion = from.version;
    app.skipReason = 'zurueck';
  }
  return 'Zurück auf ' + app.current.version;
}

module.exports = { checkApp: checkApp, updateApp: updateApp, rollbackApp: rollbackApp, noReleaseText: noReleaseText };
