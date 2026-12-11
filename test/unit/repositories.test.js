'use strict';
/*
 * Repository-Verwaltung (backend/modules/repositories): Fälle, die test/panel.test.js
 * nicht abdeckt (Startfehler beim Anbinden, gleichzeitiges Anbinden, Einstellungen,
 * Entfernen ohne fremde Daten anzufassen)
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');
const crypto = require('crypto');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-repos-'));
process.env.PANEL_DATA = dataDir;

const releases = new Map();
const files = new Map();
const gh = http.createServer(function (req, res) {
  let m = /^\/repos\/(.+)\/releases\?per_page=30$/.exec(req.url);
  if (m) {
    const list = releases.get(m[1].toLowerCase());
    if (!list) { res.writeHead(404); return res.end(); }
    res.writeHead(200);
    return res.end(JSON.stringify(list));
  }
  m = /^\/files\/(.+)$/.exec(req.url);
  if (m && files.has(m[1])) { res.writeHead(200); return res.end(files.get(m[1])); }
  res.writeHead(404);
  res.end();
});
let ghBase;

function publish(repo, version, port, failInit) {
  const tag = 'v' + version;
  const bundle = Buffer.from('module.exports = { init: function () { ' + (failInit ? "throw new Error('init kaputt');" : '') +
    " }, handle: function () { return { status: 200, body: 'ok' }; }, stop: function () {} };");
  const sha = crypto.createHash('sha256').update(bundle).digest('hex');
  const assets = [['bundle.js', bundle], ['bundle.js.sha256', sha], ['host.json', JSON.stringify({ name: 'Demo', port: port })]].map(function (f) {
    const p = repo + '/' + tag + '/' + f[0];
    files.set(p, f[1]);
    return { name: f[0], browser_download_url: ghBase + '/files/' + p };
  });
  const key = repo.toLowerCase();
  releases.set(key, [{ tag_name: tag, assets: assets }].concat(releases.get(key) || []));
}

function freePort() {
  return new Promise(function (resolve) {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', function () { const p = s.address().port; s.close(function () { resolve(p); }); });
  });
}

let repos;
let storage;
let lifecycle;
let logger;
const origLog = console.log;

test.before(async function () {
  console.log = function () {};
  await new Promise(function (r) { gh.listen(0, '127.0.0.1', r); });
  ghBase = 'http://127.0.0.1:' + gh.address().port;
  process.env.GITHUB_API = ghBase;
  repos = require('../../backend/modules/repositories/repository-service');
  storage = require('../../backend/infrastructure/storage/state');
  lifecycle = require('../../backend/modules/services/lifecycle');
  logger = require('../../backend/infrastructure/logging/logger');
  storage.loadState();
});

test.after(async function () {
  for (const a of storage.getApps()) await lifecycle.stopApp(a);
  console.log = origLog;
  gh.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('Anbinden: Voreinstellungen und Meldung', async function () {
  const port = await freePort();
  publish('o/eins', '1.0.0', port);
  const out = await repos.addApp({ repo: 'o/eins', autoUpdate: 'ja', channel: 'quatsch' });
  assert.strictEqual(out.message, 'Demo 1.0.0 läuft auf Port ' + port);
  const app = out.app;
  assert.strictEqual(app, storage.findApp('o-eins'));
  assert.strictEqual(app.channel, 'stabil', 'unbekannter Kanal → stabil');
  assert.strictEqual(app.autoUpdate, true, 'alles außer false → an');
  assert.strictEqual(app.wantRunning, true);
  assert.strictEqual(app.latest.version, '1.0.0');
  assert.ok(app.lastCheck && app.addedAt);
  assert.strictEqual(lifecycle.isRunning(app.id), true);
  assert.strictEqual((await repos.addApp({ repo: 'o/zwei-aus', autoUpdate: false, channel: 'vorab' }).catch(function (e) { return e; })).status, 404);
});

test('Anbinden: Startfehler lässt die App installiert', async function () {
  publish('o/kaputt', '1.0.0', await freePort(), true);
  const out = await repos.addApp({ repo: 'o/kaputt' });
  assert.strictEqual(out.message, 'Installiert, aber nicht gestartet: Start fehlgeschlagen: init kaputt');
  assert.strictEqual(out.app.wantRunning, false);
  assert.strictEqual(out.app.error, 'Start fehlgeschlagen: init kaputt');
  assert.strictEqual(out.app.current.version, '1.0.0');
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'state.json'), 'utf8'));
  assert.strictEqual(saved.apps.find(function (a) { return a.id === 'o-kaputt'; }).wantRunning, false, 'gespeichert');
});

test('Anbinden: gleichzeitig zweimal dasselbe Repo, ungültige Adresse', async function () {
  publish('o/doppelt', '1.0.0', await freePort());
  const results = await Promise.allSettled([repos.addApp({ repo: 'o/doppelt' }), repos.addApp({ repo: 'github.com/O/doppelt' })]);
  assert.strictEqual(results[0].status, 'fulfilled');
  assert.strictEqual(results[1].status, 'rejected');
  assert.strictEqual(results[1].reason.status, 409);
  assert.strictEqual(results[1].reason.message, 'O/doppelt ist schon angebunden');
  assert.throws(function () { repos.addApp({ repo: 'quatsch' }); }, { status: 400 }, 'wirft sofort, wie bisher');
});

test('Einstellungen', function () {
  const app = storage.findApp('o-eins');
  app.latest = { version: '9.9.9' };
  app.skipVersion = '9.9.9';
  app.skipReason = 'zurueck';

  assert.strictEqual(repos.configureApp('o-eins', { channel: 'stabil' }), app);
  assert.strictEqual(app.skipVersion, '9.9.9', 'gleicher Kanal setzt nichts zurück');

  repos.configureApp('o-eins', { channel: 'vorab' });
  assert.strictEqual(app.channel, 'vorab');
  assert.strictEqual(app.latest, null);
  assert.strictEqual(app.skipVersion, null);
  assert.strictEqual(app.skipReason, null);

  repos.configureApp('o-eins', { autoUpdate: 'true' });
  assert.strictEqual(app.autoUpdate, false, 'nur true zählt als an');
  repos.configureApp('o-eins', { autoUpdate: true });
  assert.strictEqual(app.autoUpdate, true);

  assert.throws(function () { repos.configureApp('o-eins', { channel: 'beta', autoUpdate: false }); }, { status: 400, message: 'Kanal muss stabil oder vorab sein' });
  assert.strictEqual(app.autoUpdate, true, 'bei Fehler keine Änderung');
  assert.throws(function () { repos.configureApp('fehlt', {}); }, { status: 404 });

  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'state.json'), 'utf8'));
  assert.strictEqual(saved.apps.find(function (a) { return a.id === 'o-eins'; }).channel, 'vorab', 'gespeichert');
  const log = logger.getLogs('o-eins');
  assert.ok(log.some(function (l) { return /Kanal: Vorabversion$/.test(l); }));
  assert.ok(log.some(function (l) { return /Automatisch aktualisieren: aus$/.test(l); }));
});

test('Entfernen löscht nur die eigene App', async function () {
  const other = path.join(dataDir, 'apps', 'o-kaputt', 'data', 'wichtig.txt');
  fs.mkdirSync(path.dirname(other), { recursive: true });
  fs.writeFileSync(other, 'bleibt');
  fs.mkdirSync(path.join(dataDir, 'apps', 'o-eins', 'data'), { recursive: true });

  await repos.removeApp('o-eins');
  assert.strictEqual(storage.findApp('o-eins'), null);
  assert.strictEqual(lifecycle.isRunning('o-eins'), false);
  assert.ok(!fs.existsSync(path.join(dataDir, 'apps', 'o-eins')));
  assert.strictEqual(fs.readFileSync(other, 'utf8'), 'bleibt');
  assert.deepStrictEqual(logger.getLogs('o-eins'), []);
  assert.match(logger.getLogs('panel').pop(), /Entfernt: o\/eins$/);
  await assert.rejects(repos.removeApp('o-eins'), { status: 404, message: 'App nicht gefunden' });
});
