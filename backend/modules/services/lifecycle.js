'use strict';
/*
 * Start, Stopp und Neustart einer App im Panel-Prozess. Kein eigener Zustand: Laufende Apps
 * verwaltet die Registry. wantRunning setzt der Aufrufer, nicht diese Datei.
 */

const fs = require('fs');
const path = require('path');
const { isRunning, getRunning, registerRunning, unregisterRunning } = require('../../infrastructure/runtime/registry');
const { loadModule, forgetModule } = require('../../infrastructure/runtime/module-loader');
const { createServer, listen, closeServer } = require('../../infrastructure/runtime/server');
const { appHandler } = require('../../infrastructure/runtime/app-handler');
const { appDataDir, resolveDataPath } = require('../../infrastructure/storage/paths');
const { addLog } = require('../../infrastructure/logging/logger');
const { validateAppModule } = require('../contracts/app-contract');
const { PanelError, errText } = require('../../utils/errors');
const { withTimeout } = require('../../utils/timeout');

async function callStop(app, mod) {
  if (typeof mod.stop !== 'function') {
    addLog(app.id, 'Hinweis: Die App hat kein stop(). Ihre Timer laufen bis zum Neustart des Panels weiter.');
    return;
  }
  try {
    await withTimeout(Promise.resolve().then(function () { return mod.stop(); }), 5000, 'stop()');
  } catch (e) {
    addLog(app.id, 'stop() fehlgeschlagen: ' + errText(e));
  }
}

async function startApp(app) {
  if (isRunning(app.id)) return;
  if (!app.current) throw new PanelError(409, 'Keine Version installiert');
  const inst = app.current;
  const file = path.join(resolveDataPath(inst.dir), 'bundle.js');

  let mod;
  try {
    forgetModule(file);
    mod = loadModule(file);
  } catch (e) {
    forgetModule(file);
    throw new PanelError(500, 'App lässt sich nicht laden: ' + errText(e));
  }
  try {
    validateAppModule(mod);
  } catch (e) {
    forgetModule(file);
    throw e;
  }

  const ctx = {
    dataDir: appDataDir(app.id),
    log: function (msg) { addLog(app.id, String(msg)); }
  };
  fs.mkdirSync(ctx.dataDir, { recursive: true });
  try {
    await withTimeout(Promise.resolve().then(function () { return mod.init(ctx); }), 20000, 'init()');
  } catch (e) {
    await callStop(app, mod);
    forgetModule(file);
    throw new PanelError(500, 'Start fehlgeschlagen: ' + errText(e));
  }

  const server = createServer(appHandler(app.id, mod));
  try {
    await listen(server, inst.port);
  } catch (e) {
    await callStop(app, mod);
    forgetModule(file);
    throw new PanelError(409, e.code === 'EADDRINUSE'
      ? 'Port ' + inst.port + ' ist belegt. Läuft dort noch ein anderes Programm?'
      : 'Server startet nicht: ' + errText(e));
  }
  server.on('error', function (e) { addLog(app.id, 'Serverfehler: ' + errText(e)); });

  registerRunning(app.id, { mod: mod, server: server, file: file });
  addLog(app.id, 'Läuft: Version ' + inst.version + ' auf Port ' + inst.port);
}

async function stopApp(app) {
  const r = getRunning(app.id);
  if (!r) return;
  unregisterRunning(app.id);
  await closeServer(r.server);
  await callStop(app, r.mod);
  forgetModule(r.file);
  addLog(app.id, 'Gestoppt');
}

async function restartApp(app) {
  await stopApp(app);
  await startApp(app);
}

module.exports = {
  startApp: startApp,
  stopApp: stopApp,
  restartApp: restartApp,
  isRunning: isRunning
};
