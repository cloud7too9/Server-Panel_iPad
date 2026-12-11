'use strict';
/*
 * Aktionskoordination (backend/core/actions): Serialisierung pro App, Busy-Anzeige,
 * Weiterlaufen nach Fehlern, Fehlerfelder und Speichern in withApp
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-actions-'));
process.env.PANEL_DATA = dataDir;

const { exclusive, getBusy } = require('../../backend/core/actions/queue');
const { withApp } = require('../../backend/core/actions/execute');
const storage = require('../../backend/infrastructure/storage/state');

const stateFile = path.join(dataDir, 'state.json');
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

function saved() {
  return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
}

test.after(function () { fs.rmSync(dataDir, { recursive: true, force: true }); });

test('exclusive: nacheinander pro ID, parallel für verschiedene IDs, busy', async function () {
  const order = [];
  const step = function (name, ms) {
    return async function () { order.push(name + ':start'); await sleep(ms); order.push(name + ':ende'); return name; };
  };
  assert.strictEqual(getBusy('a'), null);
  const a1 = exclusive('a', 'Erste …', step('a1', 40));
  const a2 = exclusive('a', 'Zweite …', step('a2', 10));
  const b1 = exclusive('b', 'Andere …', step('b1', 10));
  await sleep(5);
  assert.strictEqual(getBusy('a'), 'Erste …');
  assert.strictEqual(getBusy('b'), 'Andere …');
  assert.deepStrictEqual(await Promise.all([a1, a2, b1]), ['a1', 'a2', 'b1']);
  assert.deepStrictEqual(order, ['a1:start', 'b1:start', 'b1:ende', 'a1:ende', 'a2:start', 'a2:ende']);
  assert.strictEqual(getBusy('a'), null);
  assert.strictEqual(getBusy('b'), null);
});

test('exclusive: Fehler blockieren die nächste Aktion nicht', async function () {
  const first = exclusive('c', 'Kaputt …', async function () { throw new Error('kaputt'); });
  const second = exclusive('c', 'Danach …', function () { return 'weiter'; });
  await assert.rejects(first, /kaputt/);
  assert.strictEqual(await second, 'weiter');
  assert.strictEqual(getBusy('c'), null);
});

test('withApp: unbekannte App', async function () {
  storage.loadState();
  await assert.rejects(withApp('fehlt', 'x', function () {}), function (e) {
    assert.strictEqual(e.status, 404);
    assert.strictEqual(e.message, 'App nicht gefunden');
    return true;
  });
});

test('withApp: Fehlerfeld setzen, löschen und speichern', async function () {
  const app = { id: 'x', error: 'alt', checkError: 'alt' };
  storage.registerApp(app);

  assert.strictEqual(await withApp('x', 'Läuft …', function (a) {
    assert.strictEqual(a, app, 'dieselbe Referenz');
    assert.strictEqual(getBusy('x'), 'Läuft …');
    return 'fertig';
  }), 'fertig');
  assert.strictEqual(app.error, null);
  assert.strictEqual(app.checkError, 'alt', 'nur das gewählte Feld');
  assert.strictEqual(saved().apps[0].error, null, 'gespeichert');

  await assert.rejects(withApp('x', 'Sucht …', async function () { throw new Error('GitHub weg'); }, 'checkError'), /GitHub weg/);
  assert.strictEqual(app.checkError, 'GitHub weg');
  assert.strictEqual(saved().apps[0].checkError, 'GitHub weg');

  await withApp('x', 'Sucht …', function () {}, 'checkError');
  assert.strictEqual(app.checkError, null);
});

test('withApp: speichert nicht, wenn die App währenddessen entfernt wurde', async function () {
  storage.registerApp({ id: 'weg', error: null });
  storage.saveState();
  const before = fs.readFileSync(stateFile, 'utf8');

  await withApp('weg', 'Wird entfernt …', function () { storage.unregisterApp('weg'); });
  assert.strictEqual(fs.readFileSync(stateFile, 'utf8'), before, 'nichts gespeichert');

  storage.registerApp({ id: 'weg2', error: null });
  storage.saveState();
  const before2 = fs.readFileSync(stateFile, 'utf8');
  await assert.rejects(withApp('weg2', 'x', function () { storage.unregisterApp('weg2'); throw new Error('danach kaputt'); }), /danach kaputt/);
  assert.strictEqual(fs.readFileSync(stateFile, 'utf8'), before2, 'auch im Fehlerfall nichts gespeichert');
});
