'use strict';
/*
 * Pfade im Datenordner (Betriebsstruktur, siehe migration-log.md MIG-00):
 *
 *   <DATA_DIR>/state.json                    Einstellungen (config.STATE_FILE)
 *   <DATA_DIR>/apps/<id>/data/               Daten der App, bleiben bei Updates erhalten
 *   <DATA_DIR>/apps/<id>/versions/<tag>/     installierte Versionen (bundle.js, host.json)
 *
 * Installierte Versionen merken sich ihren Ordner relativ zu DATA_DIR (InstalledVersion.dir):
 * Der Pfad des Panels auf dem iPad kann sich ändern.
 */

const path = require('path');
const { DATA_DIR } = require('../../config');

function appDir(id) {
  return path.join(DATA_DIR, 'apps', id);
}

function appDataDir(id) {
  return path.join(appDir(id), 'data');
}

function versionsDir(id) {
  return path.join(appDir(id), 'versions');
}

// Ordner einer Version relativ zu DATA_DIR, so wie er im Zustand steht
function versionRelDir(id, tag) {
  return path.join('apps', id, 'versions', String(tag).replace(/[^A-Za-z0-9._-]/g, '_'));
}

// Relativen Pfad aus dem Zustand in einen absoluten umwandeln
function resolveDataPath(rel) {
  return path.join(DATA_DIR, rel);
}

module.exports = {
  appDir: appDir,
  appDataDir: appDataDir,
  versionsDir: versionsDir,
  versionRelDir: versionRelDir,
  resolveDataPath: resolveDataPath
};
