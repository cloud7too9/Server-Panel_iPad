'use strict';

const { PANEL_PORT } = require('../../config');
const { downloadAsset } = require('../../infrastructure/git/github-client');
const { validateChecksum } = require('../contracts/checksum');
const { parseManifest, validateManifest } = require('../contracts/manifest');
const { getApps } = require('../../infrastructure/storage/state');
const { versionRelDir, resolveDataPath } = require('../../infrastructure/storage/paths');
const { writeVersion } = require('../../infrastructure/filesystem/versions');
const { addLog } = require('../../infrastructure/logging/logger');

// Lädt ein Release, prüft es und legt es unter apps/<id>/versions/<tag>/ ab.
// Registriert und startet nichts; liefert die InstalledVersion.
async function install(app, rel) {
  addLog(app.id, 'Lade Version ' + rel.version + ' …');
  const bundle = await downloadAsset(rel.assets['bundle.js'], 'bundle.js');
  const shaText = (await downloadAsset(rel.assets['bundle.js.sha256'], 'bundle.js.sha256')).toString('utf8');
  const hostText = (await downloadAsset(rel.assets['host.json'], 'host.json')).toString('utf8');

  validateChecksum(bundle, shaText);
  const host = parseManifest(hostText);
  validateManifest(host, {
    appId: app.id,
    panelPort: PANEL_PORT,
    nodeMajor: parseInt(process.versions.node, 10),
    occupiedPorts: getApps().filter(function (a) { return a.current; }).map(function (a) {
      return { port: a.current.port, appId: a.id, name: a.current.name };
    })
  });
  const port = host.port;

  const relDir = versionRelDir(app.id, rel.tag);
  writeVersion(resolveDataPath(relDir), { 'bundle.js': bundle, 'host.json': hostText });

  return {
    version: rel.version,
    tag: rel.tag,
    prerelease: rel.prerelease,
    name: typeof host.name === 'string' && host.name ? host.name : app.id,
    commit: host.commit || null,
    port: port,
    dir: relDir, // relativ zu DATA_DIR: der Pfad der App auf dem iPad kann sich ändern
    installedAt: new Date().toISOString()
  };
}

module.exports = { install: install };
