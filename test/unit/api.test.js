'use strict';
/*
 * API (backend/api): Router mit eingesetztem Test-HTML (AE-09), Presenter-Felder,
 * Sicherheitsprüfungen und HTTP-Handler
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-api-'));
process.env.PANEL_DATA = dataDir;
process.env.PANEL_PORT = '3456';
process.env.PANEL_CHECK_MINUTES = '15';

const { createPanelRouter, json } = require('../../backend/api/router');
const { createPanelHandler } = require('../../backend/api/handler');
const { parseJsonBody } = require('../../backend/api/security');
const { view } = require('../../backend/api/presenter');
const storage = require('../../backend/infrastructure/storage/state');
const { getLogs } = require('../../backend/infrastructure/logging/logger');
const { PanelError } = require('../../backend/utils/errors');

const HTML = '<!doctype html><title>Test-HTML</title>';
const route = createPanelRouter(HTML);
const origLog = console.log;

test.before(function () {
  console.log = function () {};
  storage.loadState();
  storage.registerApp({
    id: 'o-demo', repo: 'o/demo', channel: 'stabil', autoUpdate: true, wantRunning: false,
    current: { version: '1.0.0', tag: 'v1.0.0', prerelease: false, name: 'Demo', commit: 'abc', port: 3999, dir: 'apps/o-demo/versions/v1.0.0', installedAt: 't1' },
    previous: null,
    latest: { tag: 'v1.1.0', version: '1.1.0', prerelease: false, publishedAt: 'p', url: 'u', assets: { 'bundle.js': 'geheim' } },
    lastCheck: 'l', skipVersion: undefined, skipReason: undefined, error: '', checkError: undefined, addedAt: 'a'
  });
});
test.after(function () {
  console.log = origLog;
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const JSON_HEADERS = { 'content-type': 'application/json' };
const EMPTY = Buffer.alloc(0);

async function fails(promise, status, message) {
  await assert.rejects(promise, function (e) {
    assert.ok(e instanceof PanelError);
    assert.strictEqual(e.status, status);
    assert.strictEqual(e.message, message);
    return true;
  });
}

test('json()', function () {
  assert.deepStrictEqual(json(201, { a: 1 }), {
    status: 201,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: '{"a":1}'
  });
});

test('Oberfläche: eingesetztes HTML unter / und /index.html', async function () {
  for (const p of ['/', '/index.html']) {
    assert.deepStrictEqual(await route('GET', p, {}, EMPTY), {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      body: HTML
    });
  }
  assert.strictEqual((await createPanelRouter('<p>anders</p>')('GET', '/', {}, EMPTY)).body, '<p>anders</p>');
});

test('GET /api/panel, /api/apps, /api/log', async function () {
  const panel = JSON.parse((await route('GET', '/api/panel', {}, EMPTY)).body);
  assert.deepStrictEqual(Object.keys(panel), ['name', 'version', 'node', 'port', 'nurDiesesGeraet', 'lan', 'pruefMinuten']);
  assert.strictEqual(panel.name, 'server-panel');
  assert.strictEqual(panel.version, '0.1.0');
  assert.strictEqual(panel.node, process.version);
  assert.strictEqual(panel.port, 3456);
  assert.strictEqual(panel.nurDiesesGeraet, true);
  assert.ok(Array.isArray(panel.lan));
  assert.strictEqual(panel.pruefMinuten, 15);

  const apps = JSON.parse((await route('GET', '/api/apps', {}, EMPTY)).body).apps;
  assert.strictEqual(apps.length, 1);
  assert.strictEqual(apps[0].id, 'o-demo');

  const log = await route('GET', '/api/log', {}, EMPTY);
  assert.strictEqual(log.status, 200);
  assert.ok(Array.isArray(JSON.parse(log.body).lines));
  const appLog = await route('GET', '/api/apps/o-demo/log', {}, EMPTY);
  assert.deepStrictEqual(JSON.parse(appLog.body), { lines: [] });
});

test('Presenter: Felder der AppView, keine Pfade oder Download-Adressen', function () {
  const v = view(storage.findApp('o-demo'));
  assert.deepStrictEqual(v, {
    id: 'o-demo', repo: 'o/demo', name: 'Demo', channel: 'stabil', autoUpdate: true, wantRunning: false,
    running: false, busy: null,
    current: { version: '1.0.0', tag: 'v1.0.0', prerelease: false, name: 'Demo', commit: 'abc', port: 3999, installedAt: 't1' },
    previous: null,
    latest: { version: '1.1.0', tag: 'v1.1.0', prerelease: false, publishedAt: 'p', url: 'u' },
    updateAvailable: true, skipVersion: null, skipReason: null, lastCheck: 'l', error: null, checkError: null
  });
  assert.strictEqual(view({ id: 'x', repo: 'o/name', current: null, latest: null }).name, 'name', 'ohne Version: Repo-Name');
  assert.strictEqual(view({ id: 'x', repo: 'o/name', current: null, latest: { version: '2.0.0' } }).updateAvailable, false);
});

test('Fehler: Pfade, Methoden, Inhalte', async function () {
  await fails(route('GET', '/gibtsnicht', {}, EMPTY), 404, 'Nicht gefunden: /gibtsnicht');
  await fails(route('GET', '/api/apps/fehlt', {}, EMPTY), 404, 'App nicht gefunden');
  await fails(route('GET', '/api/apps/O-Demo', {}, EMPTY), 404, 'Nicht gefunden: /api/apps/O-Demo');
  await fails(route('PUT', '/api/apps', JSON_HEADERS, EMPTY), 405, 'Methode nicht erlaubt');
  await fails(route('GET', '/api/apps/o-demo', {}, EMPTY), 405, 'Methode nicht erlaubt');
  await fails(route('GET', '/api/apps/o-demo/start', {}, EMPTY), 405, 'Methode nicht erlaubt');
  await fails(route('POST', '/api/apps/o-demo/tanzen', JSON_HEADERS, EMPTY), 404, 'Unbekannte Aktion: tanzen');
  await fails(route('POST', '/api/apps/o-demo/start', { 'content-type': 'text/plain' }, EMPTY), 415, 'Content-Type muss application/json sein');
  await fails(route('DELETE', '/api/apps/o-demo', {}, EMPTY), 415, 'Content-Type muss application/json sein');
  await fails(route('POST', '/api/apps', JSON_HEADERS, Buffer.from('{kaputt')), 400, 'Ungültiges JSON');
  await fails(route('POST', '/api/apps', JSON_HEADERS, Buffer.from('[1]')), 400, 'JSON-Objekt erwartet');
  await fails(route('POST', '/api/apps', JSON_HEADERS, EMPTY), 400, 'Bitte das Repo als besitzer/repo oder als GitHub-Link angeben');
  await assert.rejects(route('POST', '/api/apps/o-demo/start', JSON_HEADERS, EMPTY), function (e) {
    assert.strictEqual(e.status, 500);
    assert.ok(e.message.startsWith('App lässt sich nicht laden: Cannot find module \'' + path.join(dataDir, 'apps/o-demo/versions/v1.0.0/bundle.js') + '\''), e.message);
    return true;
  });
  assert.strictEqual(storage.findApp('o-demo').wantRunning, true, 'start setzt wantRunning auch bei Fehler');
  assert.match(storage.findApp('o-demo').error, /^App lässt sich nicht laden/);
});

test('PATCH und Stopp über den Router', async function () {
  const r = await route('PATCH', '/api/apps/o-demo', { 'content-type': 'application/json; charset=utf-8' }, Buffer.from('{"autoUpdate":false}'));
  assert.strictEqual(r.status, 200);
  const body = JSON.parse(r.body);
  assert.strictEqual(body.message, 'Gespeichert');
  assert.strictEqual(body.app.autoUpdate, false);

  const s = await route('POST', '/api/apps/o-demo/stop', JSON_HEADERS, EMPTY);
  assert.deepStrictEqual(JSON.parse(s.body).message, 'Gestoppt');
  assert.strictEqual(storage.findApp('o-demo').wantRunning, false);
  assert.strictEqual(storage.findApp('o-demo').error, null);
});

test('parseJsonBody', function () {
  assert.deepStrictEqual(parseJsonBody({ 'content-type': 'Application/JSON ; charset=utf-8' }, Buffer.from('{"a":1}')), { a: 1 });
  assert.deepStrictEqual(parseJsonBody(JSON_HEADERS, EMPTY), {});
  assert.throws(function () { parseJsonBody({}, EMPTY); }, { status: 415 });
  assert.throws(function () { parseJsonBody(JSON_HEADERS, Buffer.from('null')); }, { status: 400, message: 'JSON-Objekt erwartet' });
  assert.throws(function () { parseJsonBody(JSON_HEADERS, Buffer.from('"text"')); }, { status: 400, message: 'JSON-Objekt erwartet' });
});

test('Handler: Host-Prüfung vor dem Body, Fehlerstatus, unerwartete Fehler', async function (t) {
  const calls = [];
  const handler = createPanelHandler(async function (method, p, headers, body) {
    calls.push([method, p, body.toString()]);
    if (p === '/panel-fehler') throw new PanelError(418, 'Teekanne');
    if (p === '/absturz') throw new TypeError('ups');
    return { status: 200, headers: { 'X-Ok': '1' }, body: 'gut' };
  });
  const server = http.createServer(handler);
  await new Promise(function (r) { server.listen(0, '127.0.0.1', r); });
  t.after(function () { server.close(); });
  const port = server.address().port;

  function req(method, p, body, host) {
    return new Promise(function (resolve, reject) {
      const r = http.request({ method: method, host: '127.0.0.1', port: port, path: p, headers: host ? { Host: host } : {} }, function (res) {
        let text = '';
        res.on('data', function (c) { text += c; });
        res.on('end', function () { resolve({ status: res.statusCode, headers: res.headers, text: text }); });
      });
      r.on('error', reject);
      r.end(body);
    });
  }

  let r = await req('POST', '/x?y=1', 'inhalt');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers['x-ok'], '1');
  assert.deepStrictEqual(calls[0], ['POST', '/x', 'inhalt']);

  r = await req('GET', '/x', null, 'evil.example.com');
  assert.strictEqual(r.status, 403);
  assert.strictEqual(r.headers['content-type'], 'text/plain; charset=utf-8');
  assert.strictEqual(r.text, 'Zugriff über diesen Hostnamen ist nicht erlaubt.');
  assert.strictEqual(calls.length, 1, 'Router nicht aufgerufen');

  r = await req('GET', '/panel-fehler');
  assert.strictEqual(r.status, 418);
  assert.strictEqual(r.headers['content-type'], 'application/json; charset=utf-8');
  assert.strictEqual(r.headers['cache-control'], 'no-store');
  assert.strictEqual(r.text, '{"error":"Teekanne"}');

  r = await req('GET', '/absturz');
  assert.strictEqual(r.status, 500);
  assert.strictEqual(r.text, '{"error":"ups"}');
  assert.match(getLogs('panel').pop(), /Fehler: TypeError: ups\n {4}at /);

  r = await req('POST', '/x', Buffer.alloc(1024 * 1024 + 1));
  assert.strictEqual(r.status, 413);
  assert.strictEqual(calls.length, 3, 'zu großer Body erreicht den Router nicht');
});
