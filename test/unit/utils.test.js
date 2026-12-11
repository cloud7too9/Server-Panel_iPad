'use strict';
/*
 * Hilfsfunktionen aus backend/utils und shared/contracts
 */

const test = require('node:test');
const assert = require('node:assert');

const { PanelError, errText } = require('../../backend/utils/errors');
const { clock } = require('../../backend/utils/time');
const { withTimeout } = require('../../backend/utils/timeout');
const { REQUIRED_ASSETS } = require('../../shared/contracts/constants');

test('PanelError und errText', function () {
  const e = new PanelError(409, 'belegt');
  assert.ok(e instanceof Error);
  assert.strictEqual(e.status, 409);
  assert.strictEqual(e.message, 'belegt');
  assert.strictEqual(errText(e), 'belegt');
  assert.strictEqual(errText('Text'), 'Text');
  assert.strictEqual(errText(null), 'null');
  assert.strictEqual(errText({ message: '' }), '[object Object]');
});

test('clock', function () {
  assert.strictEqual(clock(new Date(2026, 0, 2, 3, 4, 5)), '03:04:05');
  assert.strictEqual(clock(new Date(2026, 0, 2, 23, 59, 0)), '23:59:00');
});

test('withTimeout', async function () {
  assert.strictEqual(await withTimeout(Promise.resolve(7), 1000, 'x'), 7);
  await assert.rejects(withTimeout(Promise.reject(new Error('kaputt')), 1000, 'x'), /kaputt/);
  await assert.rejects(withTimeout(new Promise(function () {}), 1500, 'init()'), {
    message: 'init() hat nach 2 s nicht geantwortet'
  });
});

test('REQUIRED_ASSETS', function () {
  assert.deepStrictEqual(REQUIRED_ASSETS, ['bundle.js', 'bundle.js.sha256', 'host.json']);
});
