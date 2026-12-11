'use strict';
/*
 * Einstellungen (backend/config.js): Standardwerte, Umgebungsvariablen und Datenordner,
 * auch wenn das Panel aus einem anderen Arbeitsverzeichnis startet.
 */

const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const CONFIG = path.join(ROOT, 'backend', 'config.js');

// Lädt die Einstellungen in einem eigenen Prozess mit genau diesen Variablen
function loadConfig(env, cwd) {
  const clean = {};
  Object.keys(process.env).forEach(function (k) {
    if (!/^PANEL_|^GITHUB_API$/.test(k)) clean[k] = process.env[k];
  });
  const out = execFileSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(require(' + JSON.stringify(CONFIG) + ')))'], {
    env: Object.assign(clean, env),
    cwd: cwd || os.tmpdir()
  });
  return JSON.parse(out);
}

test('Standardwerte', function () {
  const c = loadConfig({});
  assert.deepStrictEqual(c.PANEL, { name: 'server-panel', version: '0.1.0' });
  assert.strictEqual(c.PANEL_PORT, 3000);
  assert.strictEqual(c.PANEL_BIND, '127.0.0.1');
  assert.deepStrictEqual(c.PANEL_HOSTS, []);
  assert.strictEqual(c.CHECK_MINUTES, 30);
  assert.strictEqual(c.GITHUB_API, 'https://api.github.com');
  assert.strictEqual(c.MAX_BODY, 1024 * 1024);
  assert.strictEqual(c.MAX_DOWNLOAD, 20 * 1024 * 1024);
  assert.strictEqual(c.LOG_LINES, 300);
});

test('Datenordner: panel-data im Projektordner, unabhängig vom Arbeitsverzeichnis', function () {
  const c = loadConfig({}, os.tmpdir());
  assert.strictEqual(c.DATA_DIR, path.join(ROOT, 'panel-data'));
  assert.strictEqual(c.STATE_FILE, path.join(ROOT, 'panel-data', 'state.json'));
  assert.strictEqual(loadConfig({}, path.join(ROOT, 'test')).DATA_DIR, path.join(ROOT, 'panel-data'));
});

test('Umgebungsvariablen', function () {
  const data = path.join(os.tmpdir(), 'irgendwo');
  const c = loadConfig({
    PANEL_PORT: '3100', PANEL_BIND: '0.0.0.0', PANEL_HOSTS: ' iPad.example,, panel.example ',
    PANEL_DATA: data, PANEL_CHECK_MINUTES: '0', GITHUB_API: 'http://127.0.0.1:9999//'
  });
  assert.strictEqual(c.PANEL_PORT, 3100);
  assert.strictEqual(c.PANEL_BIND, '0.0.0.0');
  assert.deepStrictEqual(c.PANEL_HOSTS, ['ipad.example', 'panel.example']);
  assert.strictEqual(c.DATA_DIR, data);
  assert.strictEqual(c.STATE_FILE, path.join(data, 'state.json'));
  assert.strictEqual(c.CHECK_MINUTES, 0);
  assert.strictEqual(c.GITHUB_API, 'http://127.0.0.1:9999');
});

test('relativer PANEL_DATA gilt wie bisher ab dem Arbeitsverzeichnis', function () {
  const cwd = os.tmpdir();
  assert.strictEqual(loadConfig({ PANEL_DATA: 'daten' }, cwd).DATA_DIR, path.resolve(cwd, 'daten'));
});
