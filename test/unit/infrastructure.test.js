'use strict';
/*
 * Grundlegende Infrastruktur: Protokoll, Dateisystem, HTTP
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const logger = require('../../backend/infrastructure/logging/logger');
const { writeAtomic } = require('../../backend/infrastructure/filesystem/atomic');
const { writeVersion, removeDirectory, listDirectories } = require('../../backend/infrastructure/filesystem/versions');
const { httpGet } = require('../../backend/infrastructure/network/http-client');
const { readBody, send } = require('../../backend/infrastructure/network/http-helpers');
const { lanAddresses } = require('../../backend/infrastructure/network/addresses');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'panel-unit-'));
}

function startServer(handler) {
  return new Promise(function (resolve) {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', function () {
      resolve({ server: server, url: 'http://127.0.0.1:' + server.address().port });
    });
  });
}

function quiet(fn) {
  const orig = console.log;
  const out = [];
  console.log = function (s) { out.push(s); };
  try { fn(); } finally { console.log = orig; }
  return out;
}

test('Protokoll: Format, Konsole, Begrenzung, Kopie, Löschen', function () {
  const out = quiet(function () {
    logger.addLog('app-1', 'eins');
    logger.panelLog('panel');
  });
  assert.match(out[0], /^\[app-1\] \[\d\d:\d\d:\d\d\] eins$/);
  assert.match(out[1], /^\[\d\d:\d\d:\d\d\] panel$/);
  assert.match(logger.getLogs('panel')[0], /^\[\d\d:\d\d:\d\d\] panel$/);

  quiet(function () { for (let i = 0; i < 310; i++) logger.addLog('app-1', 'Zeile ' + i); });
  const lines = logger.getLogs('app-1');
  assert.strictEqual(lines.length, 300);
  assert.match(lines[299], /Zeile 309$/);
  assert.match(lines[0], /Zeile 10$/);

  lines.push('fremd');
  assert.strictEqual(logger.getLogs('app-1').length, 300, 'getLogs liefert eine Kopie');
  assert.deepStrictEqual(logger.getLogs('gibtsnicht'), []);
  logger.clearLogs('app-1');
  assert.deepStrictEqual(logger.getLogs('app-1'), []);
});

test('writeAtomic', function () {
  const dir = tmpDir();
  const file = path.join(dir, 'state.json');
  writeAtomic(file, '{"a":1}');
  writeAtomic(file, '{"a":2}');
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"a":2}');
  assert.deepStrictEqual(fs.readdirSync(dir), ['state.json'], 'keine .tmp-Datei übrig');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('writeVersion, listDirectories, removeDirectory', function () {
  const base = tmpDir();
  const dir = path.join(base, 'versions', 'v1.0.0');
  writeVersion(dir, { 'bundle.js': Buffer.from('alt'), 'host.json': '{}' });
  writeVersion(dir, { 'bundle.js': Buffer.from('neu'), 'host.json': '{"port":1}' });
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['bundle.js', 'host.json']);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'bundle.js'), 'utf8'), 'neu');
  assert.deepStrictEqual(listDirectories(path.join(base, 'versions')), ['v1.0.0']);

  // Fehler beim Schreiben: tmp wird entfernt, Fehler geht weiter
  const bad = path.join(base, 'versions', 'v2.0.0');
  assert.throws(function () { writeVersion(bad, { 'unter/ordner.js': 'x' }); }, { code: 'ENOENT' });
  assert.ok(!fs.existsSync(bad + '.tmp'));
  assert.ok(!fs.existsSync(bad));

  assert.throws(function () { listDirectories(path.join(base, 'fehlt')); }, { code: 'ENOENT' });
  removeDirectory(path.join(base, 'versions'));
  removeDirectory(path.join(base, 'versions'));
  assert.ok(!fs.existsSync(path.join(base, 'versions')));
  fs.rmSync(base, { recursive: true, force: true });
});

test('httpGet: Antwort, User-Agent, Weiterleitungen, Grenzen', async function (t) {
  const big = Buffer.alloc(20 * 1024 * 1024 + 1, 97);
  const s = await startServer(function (req, res) {
    const m = /^\/hop\/(\d+)$/.exec(req.url);
    if (m) {
      const n = Number(m[1]);
      res.writeHead(302, { Location: n > 0 ? '/hop/' + (n - 1) : '/ziel' });
      return res.end();
    }
    if (req.url === '/ziel') {
      res.writeHead(200, { 'X-Test': 'ja' });
      return res.end(JSON.stringify({ ua: req.headers['user-agent'], accept: req.headers.accept }));
    }
    if (req.url === '/gross') { res.writeHead(200); return res.end(big); }
    res.writeHead(404);
    res.end('weg');
  });
  t.after(function () { s.server.close(); });

  let r = await httpGet(s.url + '/ziel', { Accept: 'application/json' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers['x-test'], 'ja');
  assert.deepStrictEqual(JSON.parse(r.body), { ua: 'server-panel-ipad/0.1.0', accept: 'application/json' });

  r = await httpGet(s.url + '/hop/4', { Accept: 'x/y' });
  assert.strictEqual(r.status, 200, 'fünf Weiterleitungen sind erlaubt');
  assert.strictEqual(JSON.parse(r.body).accept, 'x/y', 'Header gehen bei Weiterleitungen mit');
  await assert.rejects(httpGet(s.url + '/hop/5'), { message: 'Zu viele Weiterleitungen' });

  r = await httpGet(s.url + '/fehlt');
  assert.strictEqual(r.status, 404);
  assert.strictEqual(r.body.toString(), 'weg');

  await assert.rejects(httpGet(s.url + '/gross'), { message: 'Datei größer als 20 MB' });
  await assert.rejects(httpGet('kaputt'), { message: 'Ungültige Adresse: kaputt' });
  await assert.rejects(httpGet('ftp://x/y'), { message: 'Nicht unterstützte Adresse: ftp://x/y' });
});

test('readBody und send', async function (t) {
  const s = await startServer(function (req, res) {
    readBody(req, res, function (body) {
      if (req.url === '/json') return send(res, 201, { 'Content-Type': 'application/json' }, { laenge: body.length });
      if (req.url === '/leer') return send(res, 204, null, null);
      send(res, 200, null, body);
    });
  });
  t.after(function () { s.server.close(); });

  function post(p, body) {
    return new Promise(function (resolve, reject) {
      const u = new URL(s.url + p);
      const req = http.request({ method: 'POST', hostname: u.hostname, port: u.port, path: u.pathname }, function (res) {
        const chunks = [];
        res.on('data', function (c) { chunks.push(c); });
        res.on('end', function () { resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }); });
      });
      req.on('error', reject);
      req.end(body);
    });
  }

  let r = await post('/json', 'abc');
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.text, '{"laenge":3}');
  r = await post('/echo', 'hallo');
  assert.strictEqual(r.text, 'hallo');
  r = await post('/leer', 'x');
  assert.strictEqual(r.status, 204);

  r = await post('/echo', Buffer.alloc(1024 * 1024 + 1));
  assert.strictEqual(r.status, 413);
  assert.strictEqual(r.headers['content-type'], 'application/json; charset=utf-8');
  assert.deepStrictEqual(JSON.parse(r.text), { error: 'Anfrage größer als 1 MB' });
});

test('lanAddresses', function () {
  const list = lanAddresses();
  assert.ok(Array.isArray(list));
  list.forEach(function (ip) {
    assert.match(ip, /^\d+\.\d+\.\d+\.\d+$/);
    assert.notStrictEqual(ip, '127.0.0.1');
  });
});
