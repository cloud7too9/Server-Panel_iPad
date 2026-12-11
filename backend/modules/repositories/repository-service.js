'use strict';
/*
 * Repos anbinden, einstellen und entfernen. Kein eigener Zustand.
 */

const { parseRepo, repoId } = require('./identity');
const { install } = require('../versions/installer');
const { noReleaseText } = require('../versions/updater');
const { latestRelease } = require('../../infrastructure/git/releases');
const { startApp, stopApp } = require('../services/lifecycle');
const { exclusive } = require('../../core/actions/queue');
const { withApp } = require('../../core/actions/execute');
const { findApp, registerApp, unregisterApp, saveState } = require('../../infrastructure/storage/state');
const { appDir } = require('../../infrastructure/storage/paths');
const { removeDirectory } = require('../../infrastructure/filesystem/versions');
const { addLog, panelLog, clearLogs } = require('../../infrastructure/logging/logger');
const { PanelError, errText } = require('../../utils/errors');

// Neues Repo: neuestes Release laden, installieren, starten. Startet die App nicht,
// bleibt sie installiert (wantRunning false). Ungültige Adresse wirft sofort.
function addApp(input) {
  const repo = parseRepo(input.repo);
  const id = repoId(repo);
  if (findApp(id)) return Promise.reject(new PanelError(409, repo + ' ist schon angebunden'));

  return exclusive(id, 'Wird angebunden …', async function () {
    if (findApp(id)) throw new PanelError(409, repo + ' ist schon angebunden');
    const app = {
      id: id,
      repo: repo,
      channel: input.channel === 'vorab' ? 'vorab' : 'stabil',
      autoUpdate: input.autoUpdate !== false,
      wantRunning: true,
      current: null,
      previous: null,
      latest: null,
      lastCheck: null,
      skipVersion: null,
      skipReason: null,
      error: null,
      checkError: null,
      addedAt: new Date().toISOString()
    };
    const rel = await latestRelease(app);
    if (!rel) throw new PanelError(404, noReleaseText(app));
    app.current = await install(app, rel);
    app.latest = rel;
    app.lastCheck = new Date().toISOString();
    registerApp(app);
    saveState();
    addLog(id, 'Angebunden: ' + repo + ' (Kanal ' + (app.channel === 'vorab' ? 'Vorabversion' : 'Stabil') + ')');

    try {
      await startApp(app);
      return { app: app, message: app.current.name + ' ' + app.current.version + ' läuft auf Port ' + app.current.port };
    } catch (e) {
      app.wantRunning = false;
      app.error = errText(e);
      saveState();
      addLog(id, errText(e));
      return { app: app, message: 'Installiert, aber nicht gestartet: ' + errText(e) };
    }
  });
}

// Kanal und Auto-Update ändern. Läuft wie bisher außerhalb der Warteschlange der App (R-06).
function configureApp(id, changes) {
  const app = findApp(id);
  if (!app) throw new PanelError(404, 'App nicht gefunden');
  if (changes.channel !== undefined) {
    if (changes.channel !== 'stabil' && changes.channel !== 'vorab') throw new PanelError(400, 'Kanal muss stabil oder vorab sein');
    if (changes.channel !== app.channel) {
      app.channel = changes.channel;
      app.latest = null;
      app.skipVersion = null;
      app.skipReason = null;
      addLog(id, 'Kanal: ' + (app.channel === 'vorab' ? 'Vorabversion' : 'Stabil'));
    }
  }
  if (changes.autoUpdate !== undefined) {
    app.autoUpdate = changes.autoUpdate === true;
    addLog(id, 'Automatisch aktualisieren: ' + (app.autoUpdate ? 'an' : 'aus'));
  }
  saveState();
  return app;
}

// Stoppt die App und löscht sie samt ihrer Daten (apps/<id>/)
function removeApp(id) {
  return withApp(id, 'Wird entfernt …', async function (app) {
    await stopApp(app);
    unregisterApp(app.id);
    saveState();
    removeDirectory(appDir(id));
    clearLogs(id);
    panelLog('Entfernt: ' + app.repo);
  });
}

module.exports = { addApp: addApp, configureApp: configureApp, removeApp: removeApp };
