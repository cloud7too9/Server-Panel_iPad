'use strict';
/*
 * Versionsverwaltung (backend/modules/versions) gegen ein nachgebautes GitHub:
 * Fälle, die test/panel.test.js nicht abdeckt (gestoppte Apps, Auto-Update mit Skip
 * und Fehler, Rollback ohne Vorversion, Erst-Installation ohne alte Version).
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const crypto = require('crypto');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-versions-'));
process.env.PANEL_DATA = dataDir;

// ---------------------------------------------------------------- nachgebautes GitHub

const releases = new Map(); // repo → [Release, …], neueste zuerst
const files = new Map();
const gh = http.createServer(function (req, res) {
  let m = /^\/repos\/(.+)\/releases\?per_page=30$/.exec(req.url);
  if (m) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(releases.get(m[1]) || []));
  }
  m = /^\/files\/(.+)$/.exec(req.url);
  if (m && files.has(m[1])) { res.writeHead(200); return res.end(files.get(m[1])); }
  res.writeHead(404);
  res.end();
});
let ghBase;

function appSource(version, failInit) {
  return 'module.exports = { init: function () { ' + (failInit ? "throw new Error('init kaputt');" : '') + ' },' +
    ' handle: function () { return { status: 200, body: ' + JSON.stringify(version) + ' }; }, stop: function () {} };';
}

function publish(repo, version, port, opts) {
  opts = opts || {};
  const tag = 'v' + version;
  const bundle = Buffer.from(appSource(version, opts.failInit));
  const sha = crypto.createHash('sha256').update(bundle).digest('hex');
  const host = JSON.stringify({ name: 'demo', port: port, minNode: 18, version: version, commit: 'abc' });
  const assets = [['bundle.js', bundle], ['bundle.js.sha256', sha + '  bundle.js'], ['host.json', host]].map(function (f) {
    const p = repo + '/' + tag + '/' + f[0];
    files.set(p, f[1]);
    return { name: f[0], browser_download_url: ghBase + '/files/' + p };
  });
  const list = releases.get(repo) || [];
  list.unshift({ tag_name: tag, draft: false, prerelease: !!opts.prerelease, assets: assets });
  releases.set(repo, list);
}

function freePort() {
  return new Promise(function (resolve) {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', function () { const p = s.address().port; s.close(function () { resolve(p); }); });
  });
}

// ---------------------------------------------------------------- Module

let versions;
const origLog = console.log;

test.before(async function () {
  console.log = function () {};
  await new Promise(function (r) { gh.listen(0, '127.0.0.1', r); });
  ghBase = 'http://127.0.0.1:' + gh.address().port;
  process.env.GITHUB_API = ghBase;
  versions = {
    installer: require('../../backend/modules/versions/installer'),
    switcher: require('../../backend/modules/versions/switcher'),
    updater: require('../../backend/modules/versions/updater'),
    scheduler: require('../../backend/modules/versions/scheduler'),
    storage: require('../../backend/infrastructure/storage/state'),
    lifecycle: require('../../backend/modules/services/lifecycle'),
    logger: require('../../backend/infrastructure/logging/logger')
  };
  versions.storage.loadState();
});

test.after(async function () {
  for (const a of versions.storage.getApps()) await versions.lifecycle.stopApp(a);
  console.log = origLog;
  gh.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

function newApp(id, repo, extra) {
  const app = Object.assign({
    id: id, repo: repo, channel: 'stabil', autoUpdate: true, wantRunning: false, current: null, previous: null,
    latest: null, lastCheck: null, skipVersion: null, skipReason: null, error: null, checkError: null, addedAt: new Date().toISOString()
  }, extra || {});
  versions.storage.registerApp(app);
  return app;
}

function versionDirs(id) {
  return fs.readdirSync(path.join(dataDir, 'apps', id, 'versions')).sort();
}

// ---------------------------------------------------------------- Tests

test('noReleaseText', function () {
  assert.strictEqual(versions.updater.noReleaseText({ channel: 'stabil' }), 'Kein Release (ohne Vorabversionen) mit bundle.js, bundle.js.sha256, host.json gefunden');
  assert.strictEqual(versions.updater.noReleaseText({ channel: 'vorab' }), 'Kein Release mit bundle.js, bundle.js.sha256, host.json gefunden');
});

test('install legt die Version ab und liefert InstalledVersion, ohne zu registrieren', async function () {
  const port = await freePort();
  publish('o/inst', '1.0.0', port);
  const app = { id: 'o-inst', repo: 'o/inst', channel: 'stabil' };
  const rel = await require('../../backend/infrastructure/git/releases').latestRelease(app);
  const inst = await versions.installer.install(app, rel);
  assert.deepStrictEqual(Object.keys(inst), ['version', 'tag', 'prerelease', 'name', 'commit', 'port', 'dir', 'installedAt']);
  assert.strictEqual(inst.version, '1.0.0');
  assert.strictEqual(inst.name, 'demo');
  assert.strictEqual(inst.commit, 'abc');
  assert.strictEqual(inst.port, port);
  assert.strictEqual(inst.dir, path.join('apps', 'o-inst', 'versions', 'v1.0.0'));
  assert.deepStrictEqual(fs.readdirSync(path.join(dataDir, inst.dir)).sort(), ['bundle.js', 'host.json']);
  assert.strictEqual(versions.storage.findApp('o-inst'), null);
  assert.strictEqual(versions.lifecycle.isRunning('o-inst'), false);
});

test('gestoppte App: Update installiert, startet aber nicht', async function () {
  const port = await freePort();
  publish('o/still', '1.0.0', port);
  const app = newApp('o-still', 'o/still');
  assert.strictEqual(await versions.updater.updateApp(app), 'Aktualisiert auf 1.0.0');
  assert.strictEqual(app.current.version, '1.0.0');
  assert.strictEqual(app.previous, null);
  assert.strictEqual(versions.lifecycle.isRunning(app.id), false);

  publish('o/still', '1.1.0', port);
  assert.strictEqual(await versions.updater.updateApp(app), 'Aktualisiert auf 1.1.0');
  assert.strictEqual(app.previous.version, '1.0.0');
  assert.strictEqual(versions.lifecycle.isRunning(app.id), false, 'bleibt gestoppt');
  assert.strictEqual(await versions.updater.updateApp(app), 'Schon aktuell (1.1.0)');

  // Kaputte Version bei gestoppter App: wird ohne Startversuch übernommen (R-03, unverändert)
  publish('o/still', '1.2.0', port, { failInit: true });
  assert.strictEqual(await versions.updater.updateApp(app), 'Aktualisiert auf 1.2.0');
  assert.deepStrictEqual(versionDirs(app.id), ['v1.1.0', 'v1.2.0'], 'nur aktuelle und vorherige Version');
});

test('Rollback ohne Vorversion, kein Release, Kanal', async function () {
  const app = newApp('o-leer', 'o/leer');
  await assert.rejects(versions.updater.rollbackApp(app), { status: 409, message: 'Keine vorherige Version vorhanden' });
  await assert.rejects(versions.updater.updateApp(app), { status: 404, message: 'Kein Release (ohne Vorabversionen) mit bundle.js, bundle.js.sha256, host.json gefunden' });
  assert.ok(app.lastCheck, 'lastCheck wird vor der Anfrage gesetzt');
  assert.strictEqual(app.latest, null);
});

test('erste Version startet nicht: Fehler geht unverändert weiter', async function () {
  const port = await freePort();
  publish('o/neu', '1.0.0', port, { failInit: true });
  const app = newApp('o-neu', 'o/neu', { wantRunning: true });
  await assert.rejects(versions.updater.updateApp(app), { status: 500, message: 'Start fehlgeschlagen: init kaputt' });
  assert.strictEqual(app.current.version, '1.0.0', 'ohne alte Version bleibt die neue eingetragen');
  assert.strictEqual(app.skipVersion, null);
});

test('alte und neue Version starten nicht (R-15, unverändert)', async function () {
  const port = await freePort();
  publish('o/beide', '1.0.0', port);
  const app = newApp('o-beide', 'o/beide', { wantRunning: true });
  await versions.updater.updateApp(app);
  assert.strictEqual(versions.lifecycle.isRunning(app.id), true);
  fs.writeFileSync(path.join(dataDir, app.current.dir, 'bundle.js'), 'module.exports = {');
  publish('o/beide', '1.1.0', port, { failInit: true });
  await assert.rejects(versions.updater.updateApp(app), {
    status: 500,
    message: 'Version 1.1.0 startet nicht (Start fehlgeschlagen: init kaputt). Version 1.0.0 läuft weiter.'
  });
  const log = versions.logger.getLogs(app.id);
  assert.ok(log.some(function (l) { return /Auch Version 1\.0\.0 startet nicht: App lässt sich nicht laden/.test(l); }));
  assert.strictEqual(versions.lifecycle.isRunning(app.id), false);
  assert.strictEqual(app.skipVersion, '1.1.0');
  assert.strictEqual(app.skipReason, 'startfehler');
});

test('autoCheck: Auto-Update aus, übersprungene Version, Fehler, Erfolg', async function () {
  for (const a of versions.storage.getApps()) {
    await versions.lifecycle.stopApp(a);
    versions.storage.unregisterApp(a.id);
  }
  const port1 = await freePort();
  const port2 = await freePort();
  const port3 = await freePort();
  publish('o/aus', '1.0.0', port1);
  publish('o/skip', '1.0.0', port2);
  publish('o/gut', '1.0.0', port3);
  const aus = newApp('o-aus', 'o/aus', { autoUpdate: false });
  const skip = newApp('o-skip', 'o/skip', { wantRunning: true });
  const gut = newApp('o-gut', 'o/gut', { wantRunning: true });
  for (const a of [aus, skip, gut]) await versions.updater.updateApp(a);

  publish('o/aus', '1.1.0', port1);
  publish('o/skip', '1.1.0', port2);
  skip.skipVersion = '1.1.0';
  skip.skipReason = 'zurueck';
  publish('o/gut', '1.1.0', port3);
  const fresh = newApp('o-fehlt', 'o/gibtsnicht'); // GitHub liefert keine Releases

  await versions.scheduler.autoCheck();
  assert.strictEqual(aus.current.version, '1.0.0', 'Auto-Update aus');
  assert.strictEqual(aus.latest.version, '1.1.0', 'aber gesucht');
  assert.strictEqual(skip.current.version, '1.0.0', 'übersprungene Version');
  assert.strictEqual(gut.current.version, '1.1.0');
  assert.strictEqual(gut.previous.version, '1.0.0');
  assert.strictEqual(versions.lifecycle.isRunning(gut.id), true);
  assert.strictEqual(fresh.current, null);
  assert.strictEqual(fresh.checkError, null);

  publish('o/gut', '1.2.0', port3, { failInit: true });
  await versions.scheduler.autoCheck();
  assert.strictEqual(gut.current.version, '1.1.0', 'alte Version läuft weiter');
  assert.strictEqual(gut.error, 'Automatisches Update: Version 1.2.0 startet nicht (Start fehlgeschlagen: init kaputt). Version 1.1.0 läuft weiter.');
  assert.strictEqual(gut.skipVersion, '1.2.0');
  assert.strictEqual(gut.checkError, null, 'Fehler beim Update ist kein Suchfehler');
  assert.deepStrictEqual(versionDirs(gut.id), ['v1.0.0', 'v1.1.0'], 'kaputte Version gelöscht');
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'state.json'), 'utf8'));
  assert.strictEqual(saved.apps.find(function (a) { return a.id === 'o-gut'; }).error, gut.error, 'gespeichert');

  await versions.scheduler.autoCheck();
  assert.strictEqual(gut.current.version, '1.1.0', 'übersprungen, kein neuer Versuch');
  assert.strictEqual(gut.error, 'Automatisches Update: Version 1.2.0 startet nicht (Start fehlgeschlagen: init kaputt). Version 1.1.0 läuft weiter.', 'Fehler bleibt stehen');

  // Suchfehler landen in checkError und im Protokoll, die Schleife läuft weiter
  const broken = newApp('o-kaputt', 'o/kaputt');
  releases.set('o/kaputt', 'kein Array');
  await versions.scheduler.autoCheck();
  assert.strictEqual(broken.checkError, 'Unerwartete Antwort von GitHub');
  assert.ok(versions.logger.getLogs('o-kaputt').some(function (l) { return /Suche nach Updates: Unerwartete Antwort von GitHub$/.test(l); }));
});
