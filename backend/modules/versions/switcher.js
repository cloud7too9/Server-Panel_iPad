'use strict';

const path = require('path');
const { startApp, stopApp } = require('../services/lifecycle');
const { saveState } = require('../../infrastructure/storage/state');
const { versionsDir, resolveDataPath } = require('../../infrastructure/storage/paths');
const { listDirectories, removeDirectory } = require('../../infrastructure/filesystem/versions');
const { addLog } = require('../../infrastructure/logging/logger');
const { PanelError, errText } = require('../../utils/errors');

// Nur die aktuelle und die vorherige Version behalten
function cleanupVersions(app) {
  const base = versionsDir(app.id);
  const keep = [app.current, app.previous].filter(Boolean).map(function (i) { return resolveDataPath(i.dir); });
  let entries = [];
  try {
    entries = listDirectories(base);
  } catch (e) {
    return;
  }
  entries.forEach(function (name) {
    const full = path.join(base, name);
    if (keep.indexOf(full) === -1) removeDirectory(full);
  });
}

// Wechselt auf eine andere installierte Version. Startet sie nicht, geht es zurück.
// Soll die App nicht laufen (wantRunning false), wird nur umgestellt.
// fresh: inst ist gerade installiert; startet sie nicht, wird sie gelöscht und übersprungen.
async function switchTo(app, inst, what, fresh) {
  const old = app.current;
  const oldPrevious = app.previous;

  await stopApp(app);
  app.current = inst;
  app.previous = old || null;
  saveState();

  if (app.wantRunning) {
    try {
      await startApp(app);
    } catch (e) {
      addLog(app.id, what + ' auf ' + inst.version + ' fehlgeschlagen: ' + errText(e));
      if (!old) throw e;
      app.current = old;
      app.previous = oldPrevious || null;
      if (fresh) {
        // Nicht bei jeder Suche erneut versuchen
        app.skipVersion = inst.version;
        app.skipReason = 'startfehler';
        removeDirectory(resolveDataPath(inst.dir));
      }
      saveState();
      try {
        await startApp(app);
        addLog(app.id, 'Version ' + old.version + ' läuft weiter');
      } catch (e2) {
        addLog(app.id, 'Auch Version ' + old.version + ' startet nicht: ' + errText(e2));
      }
      throw new PanelError(500, 'Version ' + inst.version + ' startet nicht (' + errText(e) + '). Version ' + old.version + ' läuft weiter.');
    }
  }
  cleanupVersions(app);
  addLog(app.id, what + ': ' + (old ? old.version + ' → ' : '') + inst.version);
}

module.exports = { switchTo: switchTo };
