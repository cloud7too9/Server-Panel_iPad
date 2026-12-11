'use strict';
/*
 * Tests für das Panel:  npm test (Quellen)  ·  npm run test:dist (gebündelte Datei)
 *
 * Startet das echte Panel als eigenen Prozess. GitHub wird durch einen kleinen
 * nachgebauten Server ersetzt (GITHUB_API), der Releases mit Test-Apps ausliefert.
 *
 * PANEL_ENTRY wählt den Einstieg: ohne Angabe backend/main.js (Quellen),
 * bei test:dist eine Kopie von dist/panel.js in einem leeren temporären Ordner.
 */

const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const PANEL_JS = process.env.PANEL_ENTRY
  ? path.resolve(process.env.PANEL_ENTRY)
  : path.join(__dirname, '..', 'backend', 'main.js');

// ---------------------------------------------------------------- Hilfen

function freePort() {
  return new Promise(function (resolve, reject) {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', function () {
      const port = s.address().port;
      s.close(function () { resolve(port); });
    });
    s.on('error', reject);
  });
}

function request(method, url, body, headers) {
  return new Promise(function (resolve, reject) {
    const u = new URL(url);
    const data = body === undefined ? null : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const req = http.request({
      method: method,
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      headers: Object.assign(
        data ? { 'Content-Length': data.length } : {},
        data && typeof body !== 'string' ? { 'Content-Type': 'application/json' } : {},
        headers || {})
    }, function (res) {
      const chunks = [];
      res.on('data', function (c) { chunks.push(c); });
      res.on('end', function () {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (e) { /* kein JSON */ }
        resolve({ status: res.statusCode, text: text, json: json });
      });
    });
    req.setTimeout(60000, function () { req.destroy(new Error('Zeitüberschreitung: ' + method + ' ' + url)); });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function waitFor(fn, what, ms) {
  const end = Date.now() + (ms || 10000);
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    await sleep(100);
  }
  throw new Error('Gewartet auf: ' + what + ' (zuletzt: ' + (last && last.message || JSON.stringify(last)) + ')');
}

// Kleine App nach dem Vertrag: zählt Aufrufe in einer Datei im dataDir.
// opts.countInits: Antwort enthält zusätzlich, wie oft init() in dieser Modulinstanz lief
function appSource(version, opts) {
  opts = opts || {};
  return [
    "'use strict';",
    "const fs = require('fs');",
    "const path = require('path');",
    'let dir = null;',
    'let timer = null;',
    'let inits = 0;',
    'module.exports = {',
    "  name: 'demo',",
    '  version: ' + JSON.stringify(version) + ',',
    '  init: async function (ctx) {',
    opts.failInit ? "    throw new Error('init kaputt');" : '',
    '    inits++;',
    '    dir = ctx.dataDir;',
    "    ctx.log('demo ' + " + JSON.stringify(version) + " + ' gestartet');",
    '    timer = setInterval(function () {}, 1000);',
    '  },',
    '  handle: async function (req) {',
    "    const f = path.join(dir, 'count.txt');",
    "    const n = (fs.existsSync(f) ? Number(fs.readFileSync(f, 'utf8')) : 0) + 1;",
    '    fs.writeFileSync(f, String(n));',
    "    return { status: 200, headers: { 'Content-Type': 'application/json' },",
    '      body: JSON.stringify({ version: ' + JSON.stringify(version) + ', count: n, path: req.path, body: req.body.toString()' +
      (opts.countInits ? ', inits: inits' : '') + ' }) };',
    '  },',
    '  stop: async function () { clearInterval(timer); }',
    '};'
  ].join('\n');
}

// ---------------------------------------------------------------- Nachgebautes GitHub

function createFakeGithub() {
  const repos = new Map();   // 'owner/repo' → [release, …] (neueste zuerst)
  const files = new Map();   // Download-Pfad → Buffer
  const fake = { port: 0, calls: 0, rateLimited: false };

  const server = http.createServer(function (req, res) {
    const u = new URL(req.url, 'http://x');
    let m = /^\/repos\/([^/]+\/[^/]+)\/releases$/.exec(u.pathname);
    if (m) {
      fake.calls++;
      if (!req.headers['user-agent']) { res.writeHead(403); return res.end('User-Agent fehlt'); }
      if (fake.rateLimited) {
        res.writeHead(403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 600) });
        return res.end('{"message":"API rate limit exceeded"}');
      }
      const list = repos.get(m[1].toLowerCase());
      if (!list) { res.writeHead(404); return res.end('{"message":"Not Found"}'); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(list));
    }
    // Wie bei GitHub: Downloads leiten auf einen anderen Pfad weiter
    m = /^\/download\/(.+)$/.exec(u.pathname);
    if (m) {
      res.writeHead(302, { Location: '/files/' + m[1] });
      return res.end();
    }
    m = /^\/files\/(.+)$/.exec(u.pathname);
    if (m && files.has(m[1])) {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      return res.end(files.get(m[1]));
    }
    res.writeHead(404);
    res.end();
  });

  fake.start = function () {
    return new Promise(function (resolve) {
      server.listen(0, '127.0.0.1', function () {
        fake.port = server.address().port;
        fake.api = 'http://127.0.0.1:' + fake.port;
        resolve();
      });
    });
  };
  fake.stop = function () { return new Promise(function (r) { server.close(r); }); };

  // Veröffentlicht ein Release; opts: { port, prerelease, failInit, badSha, noAssets, draft }
  fake.publish = function (repo, version, opts) {
    opts = opts || {};
    const key = repo.toLowerCase();
    const tag = 'v' + version;
    const bundle = Buffer.from(appSource(version, opts));
    const sha = opts.badSha ? '0'.repeat(64) : crypto.createHash('sha256').update(bundle).digest('hex');
    const host = { name: opts.name || 'demo', entry: 'bundle.js', port: opts.port, minNode: opts.minNode || 18, version: version, commit: 'abc1234' };
    const assets = [];
    if (!opts.noAssets) {
      [['bundle.js', bundle], ['bundle.js.sha256', Buffer.from(sha + '  bundle.js\n')], ['host.json', Buffer.from(JSON.stringify(host))]].forEach(function (f) {
        const p = key + '/' + tag + '/' + f[0];
        files.set(p, f[1]);
        assets.push({ name: f[0], browser_download_url: fake.api + '/download/' + p });
      });
    }
    const list = repos.get(key) || [];
    list.unshift({
      tag_name: tag, draft: !!opts.draft, prerelease: !!opts.prerelease,
      published_at: new Date().toISOString(), html_url: 'https://github.com/' + repo + '/releases/tag/' + tag, assets: assets
    });
    repos.set(key, list);
  };

  return fake;
}

// ---------------------------------------------------------------- Panel als Prozess

// opts: { entry, cwd } – andere Einstiegsdatei bzw. anderes Arbeitsverzeichnis;
// env-Werte undefined werden entfernt
function createPanel(env, opts) {
  opts = opts || {};
  const panel = { proc: null, output: '' };
  panel.start = async function () {
    const procEnv = Object.assign({}, process.env, env);
    Object.keys(procEnv).forEach(function (k) { if (procEnv[k] === undefined) delete procEnv[k]; });
    panel.proc = spawn(process.execPath, [opts.entry || PANEL_JS], {
      env: procEnv,
      cwd: opts.cwd,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    panel.proc.stdout.on('data', function (d) { panel.output += d; });
    panel.proc.stderr.on('data', function (d) { panel.output += d; });
    await waitFor(function () {
      return request('GET', panel.url + '/api/apps').then(function (r) { return r.status === 200; });
    }, 'Panel startet');
  };
  panel.stop = function () {
    return new Promise(function (resolve) {
      // Auch per Signal beendet (exitCode bleibt dann null) gilt als gestoppt
      if (!panel.proc || panel.proc.exitCode !== null || panel.proc.signalCode !== null) return resolve();
      panel.proc.once('exit', function () { resolve(); });
      panel.proc.kill();
    });
  };
  panel.url = 'http://127.0.0.1:' + env.PANEL_PORT;
  panel.api = function (method, p, body) {
    return request(method, panel.url + p, method === 'GET' ? undefined : (body || {}));
  };
  panel.app = async function (id) {
    const r = await panel.api('GET', '/api/apps');
    return r.json.apps.find(function (a) { return a.id === id; });
  };
  // Wartet, bis keine Aktion mehr läuft
  panel.idle = function (id) {
    return waitFor(async function () {
      const a = await panel.app(id);
      return a && !a.busy ? a : null;
    }, 'App ' + id + ' ist fertig');
  };
  return panel;
}

// ---------------------------------------------------------------- Tests

test('Server-Panel', async function (t) {
  const gh = createFakeGithub();
  await gh.start();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-test-'));
  const panelPort = await freePort();
  const appPort = await freePort();
  const panel = createPanel({
    PANEL_PORT: String(panelPort),
    PANEL_DATA: dataDir,
    GITHUB_API: gh.api,
    PANEL_CHECK_MINUTES: '0'
  });
  await panel.start();
  const appUrl = 'http://127.0.0.1:' + appPort;
  const id = 'owner-demo';

  t.after(async function () {
    await panel.stop();
    await gh.stop();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  await t.test('liefert die Oberfläche aus', async function () {
    const r = await request('GET', panel.url + '/');
    assert.strictEqual(r.status, 200);
    assert.match(r.text, /Server-Panel/);
    assert.match(r.text, /Repo anbinden/);
  });

  await t.test('blockt fremde Hostnamen und Anfragen ohne JSON', async function () {
    const r1 = await request('GET', panel.url + '/api/apps', undefined, { Host: 'evil.example.com:' + panelPort });
    assert.strictEqual(r1.status, 403);
    const r2 = await request('POST', panel.url + '/api/apps', 'repo=owner/demo', { 'Content-Type': 'application/x-www-form-urlencoded' });
    assert.strictEqual(r2.status, 415);
    const r3 = await request('POST', panel.url + '/api/apps', JSON.stringify({ repo: 'owner/demo' }), { 'Content-Type': 'text/plain' });
    assert.strictEqual(r3.status, 415);
    assert.strictEqual((await panel.api('GET', '/api/apps')).json.apps.length, 0);
  });

  await t.test('meldet unbekannte Repos und Repos ohne passendes Release', async function () {
    let r = await panel.api('POST', '/api/apps', { repo: 'owner/gibtsnicht' });
    assert.strictEqual(r.status, 404);
    assert.match(r.json.error, /nicht gefunden/);

    gh.publish('owner/leer', '1.0.0', { noAssets: true });
    r = await panel.api('POST', '/api/apps', { repo: 'owner/leer' });
    assert.strictEqual(r.status, 404);
    assert.match(r.json.error, /Kein Release/);

    r = await panel.api('POST', '/api/apps', { repo: 'quatsch' });
    assert.strictEqual(r.status, 400);
  });

  await t.test('lehnt ein Release mit falscher Prüfsumme ab', async function () {
    gh.publish('owner/kaputt', '1.0.0', { port: appPort, badSha: true });
    const r = await panel.api('POST', '/api/apps', { repo: 'owner/kaputt' });
    assert.strictEqual(r.status, 422);
    assert.match(r.json.error, /Prüfsumme/);
  });

  await t.test('bindet ein Repo an und startet die App', async function () {
    gh.publish('owner/demo', '1.0.0', { port: appPort });
    const r = await panel.api('POST', '/api/apps', { repo: 'https://github.com/owner/demo.git' });
    assert.strictEqual(r.status, 201, r.text);
    assert.strictEqual(r.json.app.id, id);
    assert.strictEqual(r.json.app.running, true);
    assert.strictEqual(r.json.app.current.version, '1.0.0');

    const a = await request('POST', appUrl + '/hallo', 'daten');
    assert.strictEqual(a.status, 200);
    assert.deepStrictEqual(a.json, { version: '1.0.0', count: 1, path: '/hallo', body: 'daten' });

    const again = await panel.api('POST', '/api/apps', { repo: 'owner/demo' });
    assert.strictEqual(again.status, 409);
  });

  await t.test('verhindert doppelte Ports', async function () {
    gh.publish('owner/zweite', '1.0.0', { port: appPort });
    const r = await panel.api('POST', '/api/apps', { repo: 'owner/zweite' });
    assert.strictEqual(r.status, 409);
    assert.match(r.json.error, /Port/);
  });

  await t.test('findet und installiert ein Update, Daten bleiben erhalten', async function () {
    let r = await panel.api('POST', '/api/apps/' + id + '/check');
    assert.match(r.json.message, /Aktuell \(1\.0\.0\)/);

    gh.publish('owner/demo', '1.1.0', { port: appPort });
    r = await panel.api('POST', '/api/apps/' + id + '/check');
    assert.match(r.json.message, /Update verfügbar: 1\.1\.0/);
    assert.strictEqual(r.json.app.updateAvailable, true);

    r = await panel.api('POST', '/api/apps/' + id + '/update');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.json.app.current.version, '1.1.0');
    assert.strictEqual(r.json.app.previous.version, '1.0.0');

    const a = await request('GET', appUrl + '/');
    assert.strictEqual(a.json.version, '1.1.0');
    assert.strictEqual(a.json.count, 2, 'Zähler aus dataDir geht weiter');
  });

  await t.test('Vorabversionen nur im Kanal Vorabversion', async function () {
    gh.publish('owner/demo', '1.2.0', { port: appPort, prerelease: true });
    let r = await panel.api('POST', '/api/apps/' + id + '/check');
    assert.match(r.json.message, /Aktuell \(1\.1\.0\)/);

    r = await panel.api('PATCH', '/api/apps/' + id, { channel: 'vorab' });
    assert.strictEqual(r.json.app.channel, 'vorab');
    r = await panel.api('POST', '/api/apps/' + id + '/update');
    assert.strictEqual(r.json.app.current.version, '1.2.0');
    assert.strictEqual(r.json.app.current.prerelease, true);
    assert.strictEqual((await request('GET', appUrl + '/')).json.version, '1.2.0');

    // Zurück auf Stabil: keine Rückstufung
    r = await panel.api('PATCH', '/api/apps/' + id, { channel: 'stabil' });
    r = await panel.api('POST', '/api/apps/' + id + '/update');
    assert.match(r.json.message, /Schon aktuell/);
    assert.strictEqual(r.json.app.current.version, '1.2.0');
  });

  await t.test('startet eine neue Version nicht, läuft die alte weiter', async function () {
    gh.publish('owner/demo', '1.3.0', { port: appPort, failInit: true });
    const r = await panel.api('POST', '/api/apps/' + id + '/update');
    assert.strictEqual(r.status, 500);
    assert.match(r.json.error, /1\.3\.0 startet nicht.*init kaputt.*1\.2\.0 läuft weiter/);

    const app = await panel.app(id);
    assert.strictEqual(app.current.version, '1.2.0');
    assert.strictEqual(app.running, true);
    assert.strictEqual(app.skipVersion, '1.3.0');
    assert.strictEqual(app.skipReason, 'startfehler');
    assert.match(app.error, /startet nicht/);
    assert.strictEqual((await request('GET', appUrl + '/')).json.version, '1.2.0');
    assert.ok(!fs.existsSync(path.join(dataDir, 'apps', id, 'versions', 'v1.3.0')), 'kaputte Version gelöscht');
  });

  await t.test('wechselt von Hand zur vorherigen Version zurück', async function () {
    gh.publish('owner/demo', '1.4.0', { port: appPort });
    let r = await panel.api('POST', '/api/apps/' + id + '/update');
    assert.strictEqual(r.json.app.current.version, '1.4.0');
    assert.strictEqual(r.json.app.error, null, 'Fehler vom letzten Update ist weg');

    r = await panel.api('POST', '/api/apps/' + id + '/rollback');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual(r.json.app.current.version, '1.2.0');
    assert.strictEqual(r.json.app.previous.version, '1.4.0');
    assert.strictEqual(r.json.app.skipVersion, '1.4.0', 'Auto-Update holt 1.4.0 nicht sofort wieder');
    assert.strictEqual(r.json.app.skipReason, 'zurueck');
    assert.strictEqual((await request('GET', appUrl + '/')).json.version, '1.2.0');

    const versions = fs.readdirSync(path.join(dataDir, 'apps', id, 'versions')).sort();
    assert.deepStrictEqual(versions, ['v1.2.0', 'v1.4.0'], 'nur aktuelle und vorherige Version bleiben');
  });

  await t.test('stoppt, startet und startet neu', async function () {
    let r = await panel.api('POST', '/api/apps/' + id + '/stop');
    assert.strictEqual(r.json.app.running, false);
    await assert.rejects(request('GET', appUrl + '/'));

    r = await panel.api('POST', '/api/apps/' + id + '/start');
    assert.strictEqual(r.json.app.running, true);
    assert.strictEqual((await request('GET', appUrl + '/')).status, 200);

    r = await panel.api('POST', '/api/apps/' + id + '/restart');
    assert.strictEqual(r.json.app.running, true);
    assert.strictEqual((await request('GET', appUrl + '/')).status, 200);

    const log = await panel.api('GET', '/api/apps/' + id + '/log');
    assert.ok(log.json.lines.some(function (l) { return /Gestoppt/.test(l); }));
    assert.ok(log.json.lines.some(function (l) { return /demo 1\.2\.0 gestartet/.test(l); }), 'ctx.log landet im Protokoll');
  });

  await t.test('meldet das GitHub-Limit verständlich', async function () {
    gh.rateLimited = true;
    const r = await panel.api('POST', '/api/apps/' + id + '/check');
    gh.rateLimited = false;
    assert.strictEqual(r.status, 429);
    assert.match(r.json.error, /GitHub-Limit erreicht/);
    const app = await panel.app(id);
    assert.match(app.checkError, /GitHub-Limit/);
    assert.strictEqual(app.running, true);
  });

  await t.test('nach Neustart des Panels: App läuft wieder, Auto-Update beim Start', async function () {
    await panel.api('POST', '/api/apps/' + id + '/update'); // zurück auf 1.4.0
    gh.publish('owner/demo', '1.5.0', { port: appPort });
    await panel.stop();
    await assert.rejects(request('GET', appUrl + '/'), 'App ist mit dem Panel beendet');

    const restarted = createPanel({
      PANEL_PORT: String(panelPort),
      PANEL_DATA: dataDir,
      GITHUB_API: gh.api,
      PANEL_CHECK_MINUTES: '60'
    });
    await restarted.start();
    panel.proc = restarted.proc;

    const app = await waitFor(async function () {
      const a = await restarted.app(id);
      return a && a.current.version === '1.5.0' && a.running && !a.busy ? a : null;
    }, 'Auto-Update auf 1.5.0');
    assert.strictEqual(app.previous.version, '1.4.0');
    const a = await request('GET', appUrl + '/');
    assert.strictEqual(a.json.version, '1.5.0');
  });

  await t.test('entfernt eine App samt Daten', async function () {
    const r = await panel.api('DELETE', '/api/apps/' + id);
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual((await panel.api('GET', '/api/apps')).json.apps.length, 0);
    assert.ok(!fs.existsSync(path.join(dataDir, 'apps', id)));
    await assert.rejects(request('GET', appUrl + '/'));
  });
});

// Ergänzt in MIG-14: native Modul-Ladung und Datenordner, für Quellen und ausgelieferte Datei
test('App-Datei laden und Datenordner', async function (t) {
  const gh = createFakeGithub();
  await gh.start();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-pfade-'));
  const id = 'owner-demo';
  const running = [];

  t.after(async function () {
    for (const p of running) await p.stop();
    await gh.stop();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  async function startPanel(env, opts) {
    const panel = createPanel(Object.assign({
      PANEL_PORT: String(await freePort()),
      GITHUB_API: gh.api,
      PANEL_CHECK_MINUTES: '0'
    }, env), opts);
    running.push(panel);
    await panel.start();
    return panel;
  }

  await t.test('lädt bundle.js bei jedem Start neu: Neustart, Stopp/Start, Update, Zurück', async function () {
    const appPort = await freePort();
    const appUrl = 'http://127.0.0.1:' + appPort;
    gh.publish('owner/demo', '1.0.0', { port: appPort, countInits: true });
    const panel = await startPanel({ PANEL_DATA: path.join(tmp, 'laden') });
    let r = await panel.api('POST', '/api/apps', { repo: 'owner/demo' });
    assert.strictEqual(r.status, 201, r.text);
    assert.strictEqual((await request('GET', appUrl + '/')).json.inits, 1);

    // Bliebe das Modul im require-Cache, liefe init() ein zweites Mal in derselben Instanz
    r = await panel.api('POST', '/api/apps/' + id + '/restart');
    assert.strictEqual(r.status, 200, r.text);
    assert.strictEqual((await request('GET', appUrl + '/')).json.inits, 1, 'Neustart lädt die Datei neu');

    await panel.api('POST', '/api/apps/' + id + '/stop');
    r = await panel.api('POST', '/api/apps/' + id + '/start');
    assert.strictEqual(r.json.app.running, true);
    assert.strictEqual((await request('GET', appUrl + '/')).json.inits, 1, 'Start nach Stopp lädt die Datei neu');

    gh.publish('owner/demo', '1.1.0', { port: appPort, countInits: true });
    r = await panel.api('POST', '/api/apps/' + id + '/update');
    assert.strictEqual(r.status, 200, r.text);
    let a = (await request('GET', appUrl + '/')).json;
    assert.deepStrictEqual([a.version, a.inits], ['1.1.0', 1]);

    r = await panel.api('POST', '/api/apps/' + id + '/rollback');
    assert.strictEqual(r.status, 200, r.text);
    a = (await request('GET', appUrl + '/')).json;
    assert.deepStrictEqual([a.version, a.inits], ['1.0.0', 1], 'die früher geladene Version kommt frisch aus der Datei');
    await panel.stop();
  });

  await t.test('relativer PANEL_DATA gilt ab dem Arbeitsverzeichnis', async function () {
    const cwd = fs.mkdtempSync(path.join(tmp, 'arbeit-'));
    gh.publish('owner/demo', '1.2.0', { port: await freePort() });
    const panel = await startPanel({ PANEL_DATA: 'rel-daten' }, { cwd: cwd });
    const r = await panel.api('POST', '/api/apps', { repo: 'owner/demo' });
    assert.strictEqual(r.status, 201, r.text);
    assert.ok(fs.existsSync(path.join(cwd, 'rel-daten', 'state.json')));
    assert.ok(fs.existsSync(path.join(cwd, 'rel-daten', 'apps', id, 'data')));
    assert.ok(fs.existsSync(path.join(cwd, 'rel-daten', 'apps', id, 'versions', 'v1.2.0', 'bundle.js')));
    await panel.stop();
  });

  // Bei den Quellen ist der Standard der Projektordner; den fassen Tests nicht an
  await t.test('ohne PANEL_DATA: panel-data neben der ausgelieferten Datei, unabhängig vom Arbeitsverzeichnis', {
    skip: process.env.PANEL_ENTRY ? false : 'nur mit PANEL_ENTRY (ausgelieferte Datei)'
  }, async function () {
    const home = fs.mkdtempSync(path.join(tmp, 'ipad-'));
    const cwd = fs.mkdtempSync(path.join(tmp, 'arbeit-'));
    const entry = path.join(home, 'panel.js');
    fs.copyFileSync(PANEL_JS, entry);
    gh.publish('owner/demo', '1.3.0', { port: await freePort() });
    const panel = await startPanel({ PANEL_DATA: undefined }, { entry: entry, cwd: cwd });
    const r = await panel.api('POST', '/api/apps', { repo: 'owner/demo' });
    assert.strictEqual(r.status, 201, r.text);
    assert.ok(fs.existsSync(path.join(home, 'panel-data', 'state.json')));
    assert.ok(fs.existsSync(path.join(home, 'panel-data', 'apps', id, 'data')));
    assert.ok(!fs.existsSync(path.join(cwd, 'panel-data')), 'nichts im Arbeitsverzeichnis');
    await panel.stop();
  });
});
