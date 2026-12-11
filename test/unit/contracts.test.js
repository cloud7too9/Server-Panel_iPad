'use strict';
/*
 * Vertragsprüfung (backend/modules/contracts): Prüfsumme, host.json, Modulexporte.
 * Erwartet sind die bisherigen Status, Texte und die bisherige Reihenfolge der Prüfungen.
 */

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');

const { validateChecksum } = require('../../backend/modules/contracts/checksum');
const { parseManifest, validateManifest } = require('../../backend/modules/contracts/manifest');
const { validateAppModule, getRequiredAssets } = require('../../backend/modules/contracts/app-contract');

function fails(fn, status, message) {
  assert.throws(fn, function (e) {
    assert.strictEqual(e.status, status);
    assert.strictEqual(e.message, message);
    return true;
  });
}

const ctx = {
  appId: 'owner-demo',
  panelPort: 3000,
  nodeMajor: 18,
  occupiedPorts: [
    { port: 3001, appId: 'owner-demo', name: 'demo' },
    { port: 3002, appId: 'owner-andere', name: 'Andere App' },
    { port: 3002, appId: 'owner-dritte', name: 'Dritte App' }
  ]
};

test('validateChecksum', function () {
  const bundle = Buffer.from('module.exports = {};');
  const sum = crypto.createHash('sha256').update(bundle).digest('hex');
  validateChecksum(bundle, sum + '  bundle.js\n');
  validateChecksum(bundle, '\n ' + sum.toUpperCase() + '\tbundle.js');
  validateChecksum(bundle, sum);
  const msg = 'Prüfsumme von bundle.js stimmt nicht. Download beschädigt?';
  fails(function () { validateChecksum(bundle, '0'.repeat(64) + '  bundle.js'); }, 422, msg);
  fails(function () { validateChecksum(bundle, ''); }, 422, msg);
  fails(function () { validateChecksum(Buffer.from('anders'), sum); }, 422, msg);
});

test('parseManifest', function () {
  assert.deepStrictEqual(parseManifest('{"name":"x","port":3001}'), { name: 'x', port: 3001 });
  assert.strictEqual(parseManifest('null'), null);
  fails(function () { parseManifest('{kaputt'); }, 422, 'host.json ist kein gültiges JSON');
  fails(function () { parseManifest(''); }, 422, 'host.json ist kein gültiges JSON');
});

test('validateManifest: Port', function () {
  validateManifest({ port: 3001, minNode: 18 }, ctx); // eigener Port zählt nicht
  validateManifest({ port: 1024 }, ctx);
  validateManifest({ port: 65535 }, ctx);
  const bad = 'host.json: port fehlt oder ist ungültig';
  [undefined, '3001', 3001.5, 1023, 65536, null].forEach(function (port) {
    fails(function () { validateManifest({ port: port }, ctx); }, 422, bad);
  });
  fails(function () { validateManifest({ port: 3000 }, ctx); }, 409, 'Port 3000 benutzt das Panel selbst');
  fails(function () { validateManifest({ port: 3002 }, ctx); }, 409, 'Port 3002 ist schon von Andere App belegt');
});

test('validateManifest: Node-Version', function () {
  validateManifest({ port: 3005, minNode: 18 }, ctx);
  validateManifest({ port: 3005, minNode: '18' }, ctx);
  validateManifest({ port: 3005, minNode: 0 }, ctx);
  validateManifest({ port: 3005 }, ctx);
  fails(function () { validateManifest({ port: 3005, minNode: 20 }, ctx); }, 422, 'Die App braucht Node 20, hier läuft Node 18');
  fails(function () { validateManifest({ port: 3005, minNode: '19' }, ctx); }, 422, 'Die App braucht Node 19, hier läuft Node 18');
});

test('validateManifest: Reihenfolge der Prüfungen', function () {
  fails(function () { validateManifest({ port: 80, minNode: 99 }, ctx); }, 422, 'host.json: port fehlt oder ist ungültig');
  fails(function () { validateManifest({ port: 3000, minNode: 99 }, ctx); }, 409, 'Port 3000 benutzt das Panel selbst');
  fails(function () {
    validateManifest({ port: 3000 }, Object.assign({}, ctx, { occupiedPorts: [{ port: 3000, appId: 'x', name: 'X' }] }));
  }, 409, 'Port 3000 benutzt das Panel selbst');
  fails(function () { validateManifest({ port: 3002, minNode: 99 }, ctx); }, 409, 'Port 3002 ist schon von Andere App belegt');
  assert.throws(function () { validateManifest(null, ctx); }, TypeError, 'null wie bisher kein PanelError');
});

test('validateAppModule', function () {
  validateAppModule({ init: function () {}, handle: function () {} });
  validateAppModule({ init: async function () {}, handle: async function () {}, stop: 5 });
  const msg = 'bundle.js erfüllt den Vertrag nicht: init() und handle() fehlen';
  [null, undefined, {}, { init: function () {} }, { handle: function () {} }, { init: 1, handle: function () {} }, 'text'
  ].forEach(function (mod) {
    fails(function () { validateAppModule(mod); }, 500, msg);
  });
});

test('getRequiredAssets', function () {
  const list = getRequiredAssets();
  assert.deepStrictEqual(list, ['bundle.js', 'bundle.js.sha256', 'host.json']);
  list.push('x');
  assert.strictEqual(getRequiredAssets().length, 3, 'Kopie');
});
