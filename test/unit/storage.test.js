'use strict';
/*
 * Persistenz (backend/infrastructure/storage): Laden, Speichern, beschädigte Datei,
 * gemeinsame App-Referenzen, Neuladen, Pfade
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dataDir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'panel-storage-')), 'daten');
process.env.PANEL_DATA = dataDir;

const storage = require('../../backend/infrastructure/storage/state');
const paths = require('../../backend/infrastructure/storage/paths');
const { getLogs } = require('../../backend/infrastructure/logging/logger');

const stateFile = path.join(dataDir, 'state.json');

function quiet(fn) {
  const orig = console.log;
  console.log = function () {};
  try { return fn(); } finally { console.log = orig; }
}

test.after(function () {
  fs.rmSync(path.dirname(dataDir), { recursive: true, force: true });
});

test('ohne state.json: leerer Zustand, Datenordner wird angelegt', function () {
  storage.loadState();
  assert.ok(fs.existsSync(dataDir));
  assert.ok(!fs.existsSync(stateFile));
  assert.deepStrictEqual(storage.getApps(), []);
  assert.strictEqual(storage.findApp('x'), null);
});

test('register, find, save, Referenzen, Neuladen, unregister', function () {
  const a = { id: 'a', repo: 'o/a', wantRunning: true };
  const b = { id: 'b', repo: 'o/b', wantRunning: false };
  storage.registerApp(a);
  storage.registerApp(b);
  assert.ok(!fs.existsSync(stateFile), 'registerApp speichert nicht selbst');

  const list = storage.getApps();
  assert.strictEqual(list[0], a, 'gleiche Referenz');
  assert.strictEqual(storage.findApp('b'), b);
  list.pop();
  assert.strictEqual(storage.getApps().length, 2, 'getApps liefert eine neue Liste');

  storage.findApp('a').wantRunning = false; // Änderung über die Referenz
  storage.saveState();
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), {
    apps: [{ id: 'a', repo: 'o/a', wantRunning: false }, { id: 'b', repo: 'o/b', wantRunning: false }]
  });
  assert.strictEqual(fs.readFileSync(stateFile, 'utf8'), JSON.stringify({ apps: [a, b] }, null, 2), 'Format wie bisher');

  storage.unregisterApp('a');
  assert.deepStrictEqual(storage.getApps().map(function (x) { return x.id; }), ['b']);
  assert.strictEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')).apps.length, 2, 'unregisterApp speichert nicht selbst');

  storage.loadState(); // wie nach einem Neustart
  assert.deepStrictEqual(storage.getApps().map(function (x) { return x.id; }), ['a', 'b']);
  assert.notStrictEqual(storage.findApp('a'), a, 'neue Objekte aus der Datei');
  assert.strictEqual(storage.findApp('a').wantRunning, false);
});

test('weitere Felder in state.json bleiben beim Speichern erhalten', function () {
  fs.writeFileSync(stateFile, JSON.stringify({ apps: [], extra: 1 }));
  storage.loadState();
  storage.saveState();
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), { apps: [], extra: 1 });
});

test('beschädigte state.json wird gesichert, Panel startet leer', function () {
  ['{kaputt', '{"apps": 5}', 'null'].forEach(function (text) {
    fs.readdirSync(dataDir).filter(function (n) { return /kaputt-/.test(n); }).forEach(function (n) { fs.rmSync(path.join(dataDir, n)); });
    fs.writeFileSync(stateFile, text);
    quiet(function () { storage.loadState(); });
    assert.deepStrictEqual(storage.getApps(), []);
    assert.ok(!fs.existsSync(stateFile));
    const backups = fs.readdirSync(dataDir).filter(function (n) { return /^state\.json\.kaputt-\d+$/.test(n); });
    assert.strictEqual(backups.length, 1, text);
    assert.strictEqual(fs.readFileSync(path.join(dataDir, backups[0]), 'utf8'), text, 'Inhalt unverändert gesichert');
    const log = getLogs('panel');
    assert.match(log[log.length - 1], /Einstellungen waren beschädigt \(.+\), gesichert als state\.json\.kaputt-\d+\. Bitte Repos neu anbinden\./);
  });
  storage.saveState();
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), { apps: [] });
});

test('Lesefehler außer ENOENT gehen weiter', function () {
  fs.rmSync(stateFile, { force: true });
  fs.mkdirSync(stateFile); // Ordner statt Datei
  assert.throws(function () { storage.loadState(); }, { code: 'EISDIR' });
  fs.rmSync(stateFile, { recursive: true, force: true });
});

test('Pfade', function () {
  assert.strictEqual(paths.appDir('owner-demo'), path.join(dataDir, 'apps', 'owner-demo'));
  assert.strictEqual(paths.appDataDir('owner-demo'), path.join(dataDir, 'apps', 'owner-demo', 'data'));
  assert.strictEqual(paths.versionsDir('owner-demo'), path.join(dataDir, 'apps', 'owner-demo', 'versions'));
  assert.strictEqual(paths.versionRelDir('owner-demo', 'v1.2.3'), path.join('apps', 'owner-demo', 'versions', 'v1.2.3'));
  assert.strictEqual(paths.versionRelDir('x', 'v1/2 ä'), path.join('apps', 'x', 'versions', 'v1_2__'));
  assert.strictEqual(paths.resolveDataPath(path.join('apps', 'x')), path.join(dataDir, 'apps', 'x'));
});
