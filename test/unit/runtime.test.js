'use strict';
/*
 * Laufzeit-Infrastruktur (backend/infrastructure/runtime): Registry, natives Laden
 * mit Cache, App-Server, App-Handler
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const net = require('net');

const registry = require('../../backend/infrastructure/runtime/registry');
const { loadModule, forgetModule } = require('../../backend/infrastructure/runtime/module-loader');
const { createServer, listen, closeServer } = require('../../backend/infrastructure/runtime/server');
const { appHandler } = require('../../backend/infrastructure/runtime/app-handler');
const { getLogs } = require('../../backend/infrastructure/logging/logger');

function freePort() {
  return new Promise(function (resolve) {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', function () { const p = s.address().port; s.close(function () { resolve(p); }); });
  });
}

function request(method, url, body) {
  return new Promise(function (resolve, reject) {
    const u = new URL(url);
    const req = http.request({ method: method, hostname: u.hostname, port: u.port, path: u.pathname + u.search, headers: { 'X-Test': 'ja' } }, function (res) {
      const chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () { resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }); });
    });
    req.on('error', reject);
    req.end(body);
  });
}

function quiet(fn) {
  const orig = console.log;
  console.log = function () {};
  return Promise.resolve().then(fn).finally(function () { console.log = orig; });
}

test('Registry', function () {
  assert.strictEqual(registry.isRunning('a'), false);
  assert.strictEqual(registry.getRunning('a'), null);
  const r = { mod: {}, server: {}, file: 'x' };
  registry.registerRunning('a', r);
  assert.strictEqual(registry.isRunning('a'), true);
  assert.strictEqual(registry.getRunning('a'), r);
  registry.unregisterRunning('a');
  assert.strictEqual(registry.isRunning('a'), false);
});

test('Module nativ laden, Cache vergessen, neu laden', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-mod-'));
  const file = path.join(dir, 'bundle.js');
  fs.writeFileSync(file, 'module.exports = { v: 1 };');
  assert.strictEqual(loadModule(file).v, 1);
  fs.writeFileSync(file, 'module.exports = { v: 2 };');
  assert.strictEqual(loadModule(file).v, 1, 'aus dem Cache');
  assert.ok(require.cache[require.resolve(file)]);
  forgetModule(file);
  assert.ok(!require.cache[require.resolve(file)]);
  assert.strictEqual(loadModule(file).v, 2, 'nach forgetModule neu geladen');

  // Über einen Symlink geladen: Cache-Eintrag liegt unter dem echten Pfad
  const link = path.join(dir, 'link.js');
  fs.symlinkSync(file, link);
  forgetModule(link);
  fs.writeFileSync(file, 'module.exports = { v: 3 };');
  assert.strictEqual(loadModule(link).v, 3);

  fs.rmSync(dir, { recursive: true, force: true });
  forgetModule(file); // Datei fehlt: kein Fehler
  assert.throws(function () { loadModule(file); }); // je nach Node-Pfadcache MODULE_NOT_FOUND oder ENOENT
});

test('App-Server: listen auf 0.0.0.0, Port belegt, schließen', async function () {
  const port = await freePort();
  const a = createServer(function (req, res) { res.end('ok'); });
  await listen(a, port);
  assert.strictEqual(a.address().address, '0.0.0.0');
  assert.strictEqual((await request('GET', 'http://127.0.0.1:' + port + '/')).text, 'ok');

  const b = createServer(function () {});
  await assert.rejects(listen(b, port), { code: 'EADDRINUSE' });
  assert.strictEqual(b.listenerCount('error'), 0, 'kein Fehler-Listener bleibt hängen');

  await closeServer(a);
  await assert.rejects(request('GET', 'http://127.0.0.1:' + port + '/'));
});

test('appHandler: Anfrage an handle(), Antworten und Fehler', async function () {
  const seen = [];
  const mod = {
    handle: function (req) {
      seen.push(req);
      if (req.path === '/objekt') return { status: 201, headers: { 'Content-Type': 'application/json' }, body: { a: 1 } };
      if (req.path === '/async') return Promise.resolve({ status: 200, body: 'spät' });
      if (req.path === '/wirft') throw new Error('kaputt');
      if (req.path === '/ungueltig') return { status: '200' };
      if (req.path === '/leer') return null;
      return { status: 200, headers: { 'Content-Type': 'text/plain' }, body: Buffer.from(req.method + ' ' + req.body.toString()) };
    }
  };
  const port = await freePort();
  const server = createServer(appHandler('app-x', mod));
  await listen(server, port);
  const base = 'http://127.0.0.1:' + port;

  await quiet(async function () {
    let r = await request('POST', base + '/pfad/x?a=1&b=zwei&a=3', 'daten');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.text, 'POST daten');
    const req = seen[0];
    assert.strictEqual(req.method, 'POST');
    assert.strictEqual(req.path, '/pfad/x');
    assert.deepStrictEqual(req.query, { a: '3', b: 'zwei' });
    assert.strictEqual(req.headers['x-test'], 'ja');
    assert.ok(Buffer.isBuffer(req.body));

    r = await request('GET', base + '/objekt');
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.text, '{"a":1}');
    r = await request('GET', base + '/async');
    assert.strictEqual(r.text, 'spät');

    for (const p of ['/wirft', '/ungueltig', '/leer']) {
      r = await request('GET', base + p);
      assert.strictEqual(r.status, 500, p);
      assert.strictEqual(r.headers['content-type'], 'application/json; charset=utf-8');
      assert.strictEqual(r.text, '{"error":"Interner Fehler"}');
    }
  });
  const log = getLogs('app-x');
  assert.match(log[0], /Fehler bei GET \/wirft: kaputt$/);
  assert.match(log[1], /Fehler bei GET \/ungueltig: handle\(\) hat keine gültige Antwort geliefert$/);
  assert.match(log[2], /Fehler bei GET \/leer: handle\(\) hat keine gültige Antwort geliefert$/);

  const big = await request('POST', base + '/', Buffer.alloc(1024 * 1024 + 1));
  assert.strictEqual(big.status, 413);
  await closeServer(server);
});
