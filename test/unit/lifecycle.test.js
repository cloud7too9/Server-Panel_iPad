'use strict';
/*
 * Dienstverwaltung (backend/modules/services/lifecycle.js): Start, Stopp, Neustart
 * und die Fehlerpfade beim Start
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-lifecycle-'));
process.env.PANEL_DATA = dataDir;

const lifecycle = require('../../backend/modules/services/lifecycle');
const { getLogs } = require('../../backend/infrastructure/logging/logger');

const origLog = console.log;
test.before(function () { console.log = function () {}; });
test.after(function () {
  console.log = origLog;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

function freePort() {
  return new Promise(function (resolve) {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', function () { const p = s.address().port; s.close(function () { resolve(p); }); });
  });
}

function get(port) {
  return new Promise(function (resolve, reject) {
    http.get('http://127.0.0.1:' + port + '/x', function (res) {
      let text = '';
      res.on('data', function (c) { text += c; });
      res.on('end', function () { resolve(text); });
    }).on('error', reject);
  });
}

// Legt eine installierte Version an und liefert die App dazu
let n = 0;
async function makeApp(source, opts) {
  opts = opts || {};
  const id = 'app-' + (++n);
  const rel = path.join('apps', id, 'versions', 'v1.0.0');
  fs.mkdirSync(path.join(dataDir, rel), { recursive: true });
  fs.writeFileSync(path.join(dataDir, rel, 'bundle.js'), source);
  return {
    id: id,
    wantRunning: opts.wantRunning === undefined ? false : opts.wantRunning,
    current: { version: '1.0.0', tag: 'v1.0.0', port: opts.port || await freePort(), dir: rel }
  };
}

const GOOD = [
  "let timer;",
  "module.exports = {",
  "  init: function (ctx) { global.__lcDir = ctx.dataDir; ctx.log(123); timer = setInterval(function () {}, 1000); },",
  "  handle: function (req) { return { status: 200, body: 'hallo ' + req.path + ' ' + global.__IPAD_HOST__ }; },",
  "  stop: function () { clearInterval(timer); global.__lcStopped = (global.__lcStopped || 0) + 1; }",
  "};"
].join('\n');

test('Start, doppelter Start, Stopp, Neustart', async function () {
  global.__IPAD_HOST__ = true;
  const app = await makeApp(GOOD);
  const file = path.join(dataDir, app.current.dir, 'bundle.js');

  await lifecycle.startApp(app);
  assert.strictEqual(lifecycle.isRunning(app.id), true);
  assert.strictEqual(global.__lcDir, path.join(dataDir, 'apps', app.id, 'data'));
  assert.ok(fs.statSync(global.__lcDir).isDirectory(), 'Datenordner angelegt');
  assert.strictEqual(await get(app.current.port), 'hallo /x true');
  assert.ok(require.cache[file]);
  await lifecycle.startApp(app); // läuft schon: nichts passiert
  assert.strictEqual(app.wantRunning, false, 'Lifecycle setzt wantRunning nicht');

  await lifecycle.stopApp(app);
  assert.strictEqual(lifecycle.isRunning(app.id), false);
  assert.strictEqual(global.__lcStopped, 1);
  assert.ok(!require.cache[file], 'Cache gelöscht');
  await assert.rejects(get(app.current.port));
  await lifecycle.stopApp(app); // läuft nicht: nichts passiert
  assert.strictEqual(global.__lcStopped, 1);

  await lifecycle.startApp(app);
  fs.writeFileSync(file, GOOD.replace("'hallo '", "'neu '"));
  await lifecycle.restartApp(app);
  assert.strictEqual(await get(app.current.port), 'neu /x true', 'Neustart lädt die Datei neu');
  assert.strictEqual(global.__lcStopped, 2);
  await lifecycle.stopApp(app);

  const log = getLogs(app.id);
  assert.match(log[0], /\] 123$/, 'ctx.log wandelt in Text um');
  assert.match(log[1], /Läuft: Version 1\.0\.0 auf Port \d+$/);
  assert.ok(log.some(function (l) { return /\] Gestoppt$/.test(l); }));
});

async function startFails(app, status, message) {
  await assert.rejects(lifecycle.startApp(app), function (e) {
    assert.strictEqual(e.status, status);
    if (message instanceof RegExp) assert.match(e.message, message);
    else assert.strictEqual(e.message, message);
    return true;
  });
  assert.strictEqual(lifecycle.isRunning(app.id), false);
}

test('Startfehler', async function () {
  await startFails({ id: 'leer', current: null }, 409, 'Keine Version installiert');

  let app = await makeApp('module.exports = {');
  await startFails(app, 500, /^App lässt sich nicht laden: /);
  assert.ok(!require.cache[path.join(dataDir, app.current.dir, 'bundle.js')]);

  app = await makeApp('module.exports = { init: function () {} };');
  await startFails(app, 500, 'bundle.js erfüllt den Vertrag nicht: init() und handle() fehlen');
  assert.ok(!require.cache[path.join(dataDir, app.current.dir, 'bundle.js')]);

  global.__lcStopped = 0;
  app = await makeApp(GOOD.replace('init: function (ctx) {', "init: function (ctx) { throw new Error('init kaputt');"));
  await startFails(app, 500, 'Start fehlgeschlagen: init kaputt');
  assert.strictEqual(global.__lcStopped, 1, 'stop() nach fehlgeschlagenem init');
  assert.ok(!require.cache[path.join(dataDir, app.current.dir, 'bundle.js')]);

  const blocker = net.createServer();
  const port = await freePort();
  await new Promise(function (r) { blocker.listen(port, '0.0.0.0', r); });
  app = await makeApp(GOOD, { port: port });
  await startFails(app, 409, 'Port ' + port + ' ist belegt. Läuft dort noch ein anderes Programm?');
  assert.strictEqual(global.__lcStopped, 2, 'stop() nach Portfehler');
  blocker.close();
});

test('stop() fehlt oder schlägt fehl', async function () {
  let app = await makeApp('module.exports = { init: function () {}, handle: function () { return { status: 204 }; } };');
  await lifecycle.startApp(app);
  await lifecycle.stopApp(app);
  assert.ok(getLogs(app.id).some(function (l) { return /Hinweis: Die App hat kein stop\(\)\. Ihre Timer laufen bis zum Neustart des Panels weiter\.$/.test(l); }));

  app = await makeApp("module.exports = { init: function () {}, handle: function () {}, stop: function () { throw new Error('stop kaputt'); } };");
  await lifecycle.startApp(app);
  await lifecycle.stopApp(app);
  const log = getLogs(app.id);
  assert.match(log[log.length - 2], /stop\(\) fehlgeschlagen: stop kaputt$/);
  assert.match(log[log.length - 1], /Gestoppt$/);
});
