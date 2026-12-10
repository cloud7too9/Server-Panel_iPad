'use strict';
/*
 * Server-Panel für das iPad
 *
 * Bindet GitHub-Repos über eine Oberfläche an, lädt deren Releases, startet die Apps
 * und hält sie aktuell. Eine Datei, keine Abhängigkeiten, Ziel: Node 18 (Node.js Lab).
 *
 * Start:  node panel.js   →  http://localhost:3000/
 *
 * Ein App-Repo braucht GitHub-Releases mit diesen Dateien:
 *   bundle.js          die App in einer Datei (nur eingebaute Node-Module)
 *   bundle.js.sha256   Prüfsumme (Ausgabe von sha256sum)
 *   host.json          { name, port, minNode, version, commit }
 *
 * Vertrag von bundle.js (Beispiel: Branch aufgabenliste in github.com/cloud7too9/Server-Panel_iPad):
 *   module.exports = { name, version, init(ctx), handle(req), stop() }
 *   ctx = { dataDir, log }               stop() ist optional
 *   req = { method, path, query, headers, body (Buffer) }
 *   handle() liefert { status, headers, body }
 *
 * Alle Apps laufen im selben Node-Prozess wie das Panel, jede mit eigenem Server auf
 * dem Port aus ihrer host.json.
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const crypto = require('crypto');

// ===================================================================== Einstellungen

const PANEL = { name: 'server-panel', version: '0.1.0' };

// Port der Oberfläche
const PANEL_PORT = parseInt(process.env.PANEL_PORT || '3000', 10);
// Wer die Oberfläche öffnen darf: '127.0.0.1' = nur dieses Gerät, '0.0.0.0' = ganzes WLAN.
// Die Apps selbst sind immer im WLAN erreichbar.
const PANEL_BIND = process.env.PANEL_BIND || '127.0.0.1';
// Weitere Hostnamen, unter denen die Oberfläche erreichbar sein darf (kommagetrennt)
const PANEL_HOSTS = (process.env.PANEL_HOSTS || '').split(',').map(function (h) { return h.trim().toLowerCase(); }).filter(Boolean);
// Hier liegen Einstellungen, geladene Versionen und die Daten der Apps
const DATA_DIR = path.resolve(process.env.PANEL_DATA || path.join(__dirname, 'panel-data'));
// Alle wie viele Minuten das Panel nach Updates sucht
const CHECK_MINUTES = parseInt(process.env.PANEL_CHECK_MINUTES || '30', 10);
const GITHUB_API = (process.env.GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');

const STATE_FILE = path.join(DATA_DIR, 'state.json');
const MAX_BODY = 1024 * 1024;            // 1 MB pro Anfrage an Panel und Apps
const MAX_DOWNLOAD = 20 * 1024 * 1024;   // 20 MB pro Release-Datei
const LOG_LINES = 300;
const REQUIRED_ASSETS = ['bundle.js', 'bundle.js.sha256', 'host.json'];

// Apps prüfen das und starten dann keinen eigenen Server
global.__IPAD_HOST__ = true;

// ===================================================================== Hilfsfunktionen

class PanelError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function errText(e) {
  return e && e.message ? e.message : String(e);
}

function clock(d) {
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function (n) { return String(n).padStart(2, '0'); }).join(':');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function withTimeout(promise, ms, what) {
  let timer;
  const timeout = new Promise(function (resolve, reject) {
    timer = setTimeout(function () { reject(new Error(what + ' hat nach ' + Math.round(ms / 1000) + ' s nicht geantwortet')); }, ms);
  });
  return Promise.race([promise, timeout]).finally(function () { clearTimeout(timer); });
}

// "v1.2.3" oder "1.2.3" → [1, 2, 3]
function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || ''));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

// Ist a neuer als b?
function isNewer(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return a !== b;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i];
  }
  return false;
}

function lanAddresses() {
  const out = [];
  const ifs = os.networkInterfaces();
  Object.keys(ifs).forEach(function (name) {
    (ifs[name] || []).forEach(function (a) {
      if ((a.family === 'IPv4' || a.family === 4) && !a.internal) out.push(a.address);
    });
  });
  return out;
}

function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

// ===================================================================== Protokoll

const logs = new Map(); // App-ID oder 'panel' → Zeilen

function addLog(id, msg) {
  const line = '[' + clock(new Date()) + '] ' + msg;
  let lines = logs.get(id);
  if (!lines) logs.set(id, lines = []);
  lines.push(line);
  if (lines.length > LOG_LINES) lines.splice(0, lines.length - LOG_LINES);
  console.log((id === 'panel' ? '' : '[' + id + '] ') + line);
}

function panelLog(msg) {
  addLog('panel', msg);
}

// ===================================================================== Zustand

let state = { apps: [] };

function loadState() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  let text;
  try {
    text = fs.readFileSync(STATE_FILE, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return;
    throw e;
  }
  try {
    state = JSON.parse(text);
    if (!Array.isArray(state.apps)) throw new Error('apps fehlt');
  } catch (e) {
    // Kaputte Datei beiseitelegen statt das Panel nicht starten zu lassen.
    // Die Daten der Apps bleiben erhalten und werden beim erneuten Anbinden weiterverwendet.
    const backup = STATE_FILE + '.kaputt-' + Date.now();
    fs.renameSync(STATE_FILE, backup);
    state = { apps: [] };
    panelLog('Einstellungen waren beschädigt (' + errText(e) + '), gesichert als ' + path.basename(backup) + '. Bitte Repos neu anbinden.');
  }
}

function saveState() {
  writeAtomic(STATE_FILE, JSON.stringify(state, null, 2));
}

function findApp(id) {
  return state.apps.find(function (a) { return a.id === id; }) || null;
}

function appDir(id) {
  return path.join(DATA_DIR, 'apps', id);
}

// "owner/repo", "github.com/owner/repo" oder "https://github.com/owner/repo(.git)(/…)"
function parseRepo(input) {
  let s = String(input || '').trim();
  s = s.replace(/^https?:\/\//i, '').replace(/^(www\.)?github\.com\//i, '');
  const parts = s.split(/[/?#]/).filter(Boolean);
  if (parts.length < 2) throw new PanelError(400, 'Bitte das Repo als besitzer/repo oder als GitHub-Link angeben');
  const owner = parts[0];
  const name = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(name)) {
    throw new PanelError(400, 'Ungültiger Repo-Name: ' + owner + '/' + name);
  }
  return owner + '/' + name;
}

function repoId(repo) {
  return repo.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

// ===================================================================== GitHub

// HTTP-GET mit Weiterleitungen. Kein fetch: Das gibt es in Node.js Lab nicht.
function httpGet(url, headers, redirects) {
  redirects = redirects || 0;
  return new Promise(function (resolve, reject) {
    let u;
    try {
      u = new URL(url);
    } catch (e) {
      return reject(new Error('Ungültige Adresse: ' + url));
    }
    const lib = u.protocol === 'https:' ? https : u.protocol === 'http:' ? http : null;
    if (!lib) return reject(new Error('Nicht unterstützte Adresse: ' + url));

    const req = lib.get(u, { headers: Object.assign({ 'User-Agent': 'server-panel-ipad/' + PANEL.version }, headers) }, function (res) {
      if ([301, 302, 303, 307, 308].indexOf(res.statusCode) !== -1 && res.headers.location) {
        res.resume();
        if (redirects >= 5) return reject(new Error('Zu viele Weiterleitungen'));
        return resolve(httpGet(new URL(res.headers.location, u).toString(), headers, redirects + 1));
      }
      const chunks = [];
      let size = 0;
      res.on('data', function (c) {
        size += c.length;
        if (size > MAX_DOWNLOAD) req.destroy(new Error('Datei größer als 20 MB'));
        else chunks.push(c);
      });
      res.on('end', function () {
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) });
      });
      res.on('error', reject);
    });
    req.setTimeout(30000, function () { req.destroy(new Error('Zeitüberschreitung bei ' + u.host)); });
    req.on('error', reject);
  });
}

async function githubApi(apiPath) {
  let r;
  try {
    r = await httpGet(GITHUB_API + apiPath, { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
  } catch (e) {
    throw new PanelError(502, 'GitHub nicht erreichbar: ' + errText(e));
  }
  if (r.status === 200) {
    try {
      return JSON.parse(r.body.toString('utf8'));
    } catch (e) {
      throw new PanelError(502, 'GitHub hat keine gültige Antwort geschickt');
    }
  }
  if (r.status === 404) throw new PanelError(404, 'Repo nicht gefunden. Ist es öffentlich und richtig geschrieben?');
  if ((r.status === 403 || r.status === 429) && r.headers['x-ratelimit-remaining'] === '0') {
    const reset = parseInt(r.headers['x-ratelimit-reset'], 10);
    const when = reset ? ' Wieder möglich ab ' + clock(new Date(reset * 1000)).slice(0, 5) + ' Uhr.' : '';
    throw new PanelError(429, 'GitHub-Limit erreicht (60 Anfragen pro Stunde ohne Anmeldung).' + when);
  }
  throw new PanelError(502, 'GitHub antwortet mit Status ' + r.status);
}

// Neuestes Release des Kanals, das alle nötigen Dateien hat
async function latestRelease(app) {
  const list = await githubApi('/repos/' + app.repo + '/releases?per_page=30');
  if (!Array.isArray(list)) throw new PanelError(502, 'Unerwartete Antwort von GitHub');
  for (const rel of list) {
    if (rel.draft) continue;
    if (rel.prerelease && app.channel !== 'vorab') continue;
    const assets = {};
    (rel.assets || []).forEach(function (a) {
      if (REQUIRED_ASSETS.indexOf(a.name) !== -1) assets[a.name] = a.browser_download_url;
    });
    if (!REQUIRED_ASSETS.every(function (n) { return assets[n]; })) continue;
    return {
      tag: rel.tag_name,
      version: String(rel.tag_name).replace(/^v/, ''),
      prerelease: !!rel.prerelease,
      publishedAt: rel.published_at || null,
      url: rel.html_url || null,
      assets: assets
    };
  }
  return null;
}

function noReleaseText(app) {
  return 'Kein Release ' + (app.channel === 'vorab' ? '' : '(ohne Vorabversionen) ') +
    'mit ' + REQUIRED_ASSETS.join(', ') + ' gefunden';
}

async function downloadAsset(url, name) {
  let r;
  try {
    r = await httpGet(url, { Accept: 'application/octet-stream' });
  } catch (e) {
    throw new PanelError(502, name + ' konnte nicht geladen werden: ' + errText(e));
  }
  if (r.status !== 200) throw new PanelError(502, name + ' konnte nicht geladen werden (Status ' + r.status + ')');
  return r.body;
}

// Lädt ein Release, prüft es und legt es unter apps/<id>/versions/<tag>/ ab
async function install(app, rel) {
  addLog(app.id, 'Lade Version ' + rel.version + ' …');
  const bundle = await downloadAsset(rel.assets['bundle.js'], 'bundle.js');
  const shaText = (await downloadAsset(rel.assets['bundle.js.sha256'], 'bundle.js.sha256')).toString('utf8');
  const hostText = (await downloadAsset(rel.assets['host.json'], 'host.json')).toString('utf8');

  const expected = (shaText.trim().split(/\s+/)[0] || '').toLowerCase();
  if (expected !== sha256(bundle)) throw new PanelError(422, 'Prüfsumme von bundle.js stimmt nicht. Download beschädigt?');

  let host;
  try {
    host = JSON.parse(hostText);
  } catch (e) {
    throw new PanelError(422, 'host.json ist kein gültiges JSON');
  }
  const port = host.port;
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new PanelError(422, 'host.json: port fehlt oder ist ungültig');
  if (port === PANEL_PORT) throw new PanelError(409, 'Port ' + port + ' benutzt das Panel selbst');
  const other = state.apps.find(function (a) { return a.id !== app.id && a.current && a.current.port === port; });
  if (other) throw new PanelError(409, 'Port ' + port + ' ist schon von ' + other.current.name + ' belegt');
  const minNode = Number(host.minNode || 0);
  const nodeMajor = parseInt(process.versions.node, 10);
  if (minNode && nodeMajor < minNode) throw new PanelError(422, 'Die App braucht Node ' + minNode + ', hier läuft Node ' + nodeMajor);

  const relDir = path.join('apps', app.id, 'versions', String(rel.tag).replace(/[^A-Za-z0-9._-]/g, '_'));
  const dir = path.join(DATA_DIR, relDir);
  const tmp = dir + '.tmp';
  fs.rmSync(tmp, { recursive: true, force: true });
  try {
    fs.mkdirSync(tmp, { recursive: true });
    fs.writeFileSync(path.join(tmp, 'bundle.js'), bundle);
    fs.writeFileSync(path.join(tmp, 'host.json'), hostText);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmp, dir);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }

  return {
    version: rel.version,
    tag: rel.tag,
    prerelease: rel.prerelease,
    name: typeof host.name === 'string' && host.name ? host.name : app.id,
    commit: host.commit || null,
    port: port,
    dir: relDir, // relativ zu DATA_DIR: der Pfad der App auf dem iPad kann sich ändern
    installedAt: new Date().toISOString()
  };
}

// Nur die aktuelle und die vorherige Version behalten
function cleanupVersions(app) {
  const base = path.join(appDir(app.id), 'versions');
  const keep = [app.current, app.previous].filter(Boolean).map(function (i) { return path.join(DATA_DIR, i.dir); });
  let entries = [];
  try {
    entries = fs.readdirSync(base);
  } catch (e) {
    return;
  }
  entries.forEach(function (name) {
    const full = path.join(base, name);
    if (keep.indexOf(full) === -1) fs.rmSync(full, { recursive: true, force: true });
  });
}

// ===================================================================== Apps ausführen

const running = new Map(); // App-ID → { mod, server, file }

function readBody(req, res, done) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  req.on('data', function (c) {
    if (tooLarge) return;
    size += c.length;
    if (size > MAX_BODY) {
      tooLarge = true;
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', Connection: 'close' });
      res.end(JSON.stringify({ error: 'Anfrage größer als 1 MB' }));
    } else {
      chunks.push(c);
    }
  });
  req.on('end', function () {
    if (!tooLarge) done(Buffer.concat(chunks));
  });
}

function send(res, status, headers, body) {
  if (res.headersSent) return;
  if (body != null && typeof body !== 'string' && !Buffer.isBuffer(body) && !(body instanceof Uint8Array)) {
    body = JSON.stringify(body);
  }
  res.writeHead(status, headers || {});
  res.end(body == null ? '' : body);
}

function appHandler(id, mod) {
  return function (req, res) {
    readBody(req, res, function (body) {
      const url = new URL(req.url, 'http://localhost');
      const query = {};
      url.searchParams.forEach(function (v, k) { query[k] = v; });
      const call = Promise.resolve().then(function () {
        return mod.handle({ method: req.method, path: url.pathname, query: query, headers: req.headers, body: body });
      });
      withTimeout(call, 30000, 'handle()').then(function (out) {
        if (!out || !Number.isInteger(out.status)) throw new Error('handle() hat keine gültige Antwort geliefert');
        send(res, out.status, out.headers, out.body);
      }).catch(function (e) {
        addLog(id, 'Fehler bei ' + req.method + ' ' + url.pathname + ': ' + errText(e));
        send(res, 500, { 'Content-Type': 'application/json; charset=utf-8' }, JSON.stringify({ error: 'Interner Fehler' }));
      });
    });
  };
}

function listen(server, port) {
  return new Promise(function (resolve, reject) {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', function () {
      server.removeListener('error', reject);
      resolve();
    });
  });
}

function closeServer(server) {
  return new Promise(function (resolve) {
    const t = setTimeout(resolve, 3000);
    server.close(function () { clearTimeout(t); resolve(); });
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  });
}

// Node legt Module unter ihrem echten Pfad ab (Symlinks aufgelöst), daher über require.resolve
function forgetModule(file) {
  try {
    delete require.cache[require.resolve(file)];
  } catch (e) {
    // Datei gibt es nicht mehr: nichts zu vergessen
  }
}

async function callStop(app, mod) {
  if (typeof mod.stop !== 'function') {
    addLog(app.id, 'Hinweis: Die App hat kein stop(). Ihre Timer laufen bis zum Neustart des Panels weiter.');
    return;
  }
  try {
    await withTimeout(Promise.resolve().then(function () { return mod.stop(); }), 5000, 'stop()');
  } catch (e) {
    addLog(app.id, 'stop() fehlgeschlagen: ' + errText(e));
  }
}

async function startApp(app) {
  if (running.has(app.id)) return;
  if (!app.current) throw new PanelError(409, 'Keine Version installiert');
  const inst = app.current;
  const file = path.join(DATA_DIR, inst.dir, 'bundle.js');

  let mod;
  try {
    forgetModule(file);
    mod = require(file);
  } catch (e) {
    forgetModule(file);
    throw new PanelError(500, 'App lässt sich nicht laden: ' + errText(e));
  }
  if (!mod || typeof mod.init !== 'function' || typeof mod.handle !== 'function') {
    forgetModule(file);
    throw new PanelError(500, 'bundle.js erfüllt den Vertrag nicht: init() und handle() fehlen');
  }

  const ctx = {
    dataDir: path.join(appDir(app.id), 'data'),
    log: function (msg) { addLog(app.id, String(msg)); }
  };
  fs.mkdirSync(ctx.dataDir, { recursive: true });
  try {
    await withTimeout(Promise.resolve().then(function () { return mod.init(ctx); }), 20000, 'init()');
  } catch (e) {
    await callStop(app, mod);
    forgetModule(file);
    throw new PanelError(500, 'Start fehlgeschlagen: ' + errText(e));
  }

  const server = http.createServer(appHandler(app.id, mod));
  try {
    await listen(server, inst.port);
  } catch (e) {
    await callStop(app, mod);
    forgetModule(file);
    throw new PanelError(409, e.code === 'EADDRINUSE'
      ? 'Port ' + inst.port + ' ist belegt. Läuft dort noch ein anderes Programm?'
      : 'Server startet nicht: ' + errText(e));
  }
  server.on('error', function (e) { addLog(app.id, 'Serverfehler: ' + errText(e)); });

  running.set(app.id, { mod: mod, server: server, file: file });
  addLog(app.id, 'Läuft: Version ' + inst.version + ' auf Port ' + inst.port);
}

async function stopApp(app) {
  const r = running.get(app.id);
  if (!r) return;
  running.delete(app.id);
  await closeServer(r.server);
  await callStop(app, r.mod);
  forgetModule(r.file);
  addLog(app.id, 'Gestoppt');
}

// Wechselt auf eine andere installierte Version. Startet sie nicht, geht es zurück.
async function switchTo(app, inst, what, fresh) {
  const old = app.current;
  const oldPrevious = app.previous;

  await stopApp(app);
  app.current = inst;
  app.previous = old || null;
  saveState();

  if (app.wantRunning) {
    try {
      await startApp(app);
    } catch (e) {
      addLog(app.id, what + ' auf ' + inst.version + ' fehlgeschlagen: ' + errText(e));
      if (!old) throw e;
      app.current = old;
      app.previous = oldPrevious || null;
      if (fresh) {
        // Nicht bei jeder Suche erneut versuchen
        app.skipVersion = inst.version;
        app.skipReason = 'startfehler';
        fs.rmSync(path.join(DATA_DIR, inst.dir), { recursive: true, force: true });
      }
      saveState();
      try {
        await startApp(app);
        addLog(app.id, 'Version ' + old.version + ' läuft weiter');
      } catch (e2) {
        addLog(app.id, 'Auch Version ' + old.version + ' startet nicht: ' + errText(e2));
      }
      throw new PanelError(500, 'Version ' + inst.version + ' startet nicht (' + errText(e) + '). Version ' + old.version + ' läuft weiter.');
    }
  }
  cleanupVersions(app);
  addLog(app.id, what + ': ' + (old ? old.version + ' → ' : '') + inst.version);
}

// ===================================================================== Aktionen

// Pro App läuft immer nur eine Aktion gleichzeitig
const queues = new Map();
const busy = new Map(); // App-ID → Beschreibung der laufenden Aktion

function exclusive(id, label, fn) {
  const prev = queues.get(id) || Promise.resolve();
  const run = prev.then(function () {
    busy.set(id, label);
    return fn();
  }).finally(function () {
    busy.delete(id);
  });
  queues.set(id, run.catch(function () {}));
  return run;
}

// Führt fn mit der App aus und merkt sich einen Fehler für die Anzeige:
// in app.error (Starten, Update …) oder in app.checkError (Suche nach Updates)
function withApp(id, label, fn, errorField) {
  const field = errorField || 'error';
  return exclusive(id, label, async function () {
    const app = findApp(id);
    if (!app) throw new PanelError(404, 'App nicht gefunden');
    try {
      const result = await fn(app);
      app[field] = null;
      if (findApp(id)) saveState();
      return result;
    } catch (e) {
      if (findApp(id)) {
        app[field] = errText(e);
        saveState();
      }
      throw e;
    }
  });
}

async function checkApp(app) {
  app.lastCheck = new Date().toISOString();
  const rel = await latestRelease(app);
  app.latest = rel;
  saveState();
  return rel;
}

function addApp(input) {
  const repo = parseRepo(input.repo);
  const id = repoId(repo);
  if (findApp(id)) return Promise.reject(new PanelError(409, repo + ' ist schon angebunden'));

  return exclusive(id, 'Wird angebunden …', async function () {
    if (findApp(id)) throw new PanelError(409, repo + ' ist schon angebunden');
    const app = {
      id: id,
      repo: repo,
      channel: input.channel === 'vorab' ? 'vorab' : 'stabil',
      autoUpdate: input.autoUpdate !== false,
      wantRunning: true,
      current: null,
      previous: null,
      latest: null,
      lastCheck: null,
      skipVersion: null,
      skipReason: null,
      error: null,
      checkError: null,
      addedAt: new Date().toISOString()
    };
    const rel = await latestRelease(app);
    if (!rel) throw new PanelError(404, noReleaseText(app));
    app.current = await install(app, rel);
    app.latest = rel;
    app.lastCheck = new Date().toISOString();
    state.apps.push(app);
    saveState();
    addLog(id, 'Angebunden: ' + repo + ' (Kanal ' + (app.channel === 'vorab' ? 'Vorabversion' : 'Stabil') + ')');

    try {
      await startApp(app);
      return { app: app, message: app.current.name + ' ' + app.current.version + ' läuft auf Port ' + app.current.port };
    } catch (e) {
      app.wantRunning = false;
      app.error = errText(e);
      saveState();
      addLog(id, errText(e));
      return { app: app, message: 'Installiert, aber nicht gestartet: ' + errText(e) };
    }
  });
}

async function updateApp(app) {
  const rel = await checkApp(app);
  if (!rel) throw new PanelError(404, noReleaseText(app));
  if (app.current && !isNewer(rel.version, app.current.version)) return 'Schon aktuell (' + app.current.version + ')';
  await switchTo(app, await install(app, rel), 'Update', true);
  app.skipVersion = null;
  app.skipReason = null;
  return 'Aktualisiert auf ' + app.current.version;
}

async function rollbackApp(app) {
  if (!app.previous) throw new PanelError(409, 'Keine vorherige Version vorhanden');
  const from = app.current;
  await switchTo(app, app.previous, 'Zurück', false);
  // Sonst würde das automatische Update gleich wieder die neuere Version holen
  if (from) {
    app.skipVersion = from.version;
    app.skipReason = 'zurueck';
  }
  return 'Zurück auf ' + app.current.version;
}

async function autoCheck() {
  for (const app of state.apps.slice()) {
    await withApp(app.id, 'Sucht nach Updates …', async function (a) {
      const rel = await checkApp(a);
      if (!a.autoUpdate || !rel || !a.current) return;
      if (!isNewer(rel.version, a.current.version) || rel.version === a.skipVersion) return;
      addLog(a.id, 'Automatisches Update auf ' + rel.version);
      try {
        await switchTo(a, await install(a, rel), 'Automatisches Update', true);
        a.error = null;
      } catch (e) {
        a.error = 'Automatisches Update: ' + errText(e);
        addLog(a.id, a.error);
      }
      saveState();
    }, 'checkError').catch(function (e) {
      addLog(app.id, 'Suche nach Updates: ' + errText(e));
    });
  }
}

// ===================================================================== Oberfläche: API

function view(app) {
  const inst = function (i) {
    return i ? { version: i.version, tag: i.tag, prerelease: i.prerelease, name: i.name, commit: i.commit, port: i.port, installedAt: i.installedAt } : null;
  };
  return {
    id: app.id,
    repo: app.repo,
    name: app.current ? app.current.name : app.repo.split('/')[1],
    channel: app.channel,
    autoUpdate: app.autoUpdate,
    wantRunning: app.wantRunning,
    running: running.has(app.id),
    busy: busy.get(app.id) || null,
    current: inst(app.current),
    previous: inst(app.previous),
    latest: app.latest ? { version: app.latest.version, tag: app.latest.tag, prerelease: app.latest.prerelease, publishedAt: app.latest.publishedAt, url: app.latest.url } : null,
    updateAvailable: !!(app.latest && app.current && isNewer(app.latest.version, app.current.version)),
    skipVersion: app.skipVersion || null,
    skipReason: app.skipReason || null,
    lastCheck: app.lastCheck,
    error: app.error || null,
    checkError: app.checkError || null
  };
}

function json(status, obj) {
  return {
    status: status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(obj)
  };
}

// Schutz gegen DNS-Rebinding: Eine fremde Webseite könnte ihren Namen auf die
// Adresse des iPads zeigen lassen. Erlaubt sind daher nur IP-Adressen und lokale Namen.
function hostAllowed(hostHeader) {
  if (!hostHeader) return false;
  let host = String(hostHeader).toLowerCase();
  if (host[0] === '[') host = host.slice(1, host.indexOf(']'));
  else host = host.replace(/:\d+$/, '');
  if (net.isIP(host)) return true;
  if (host === 'localhost' || host.indexOf('.') === -1) return true;
  if (/\.(local|localhost|lan|home\.arpa|fritz\.box)$/.test(host)) return true;
  return PANEL_HOSTS.indexOf(host) !== -1;
}

// Schutz gegen CSRF: application/json erzwingt beim Browser eine Rückfrage (Preflight),
// die das Panel nicht beantwortet. Fremde Seiten kommen so nicht durch.
function parseJsonBody(headers, body) {
  const type = String(headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new PanelError(415, 'Content-Type muss application/json sein');
  if (!body.length) return {};
  let data;
  try {
    data = JSON.parse(body.toString('utf8'));
  } catch (e) {
    throw new PanelError(400, 'Ungültiges JSON');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new PanelError(400, 'JSON-Objekt erwartet');
  return data;
}

async function panelRoute(method, p, headers, rawBody) {
  if (method === 'GET' && (p === '/' || p === '/index.html')) {
    return { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, body: FRONTEND };
  }
  if (method === 'GET' && p === '/api/panel') {
    return json(200, {
      name: PANEL.name,
      version: PANEL.version,
      node: process.version,
      port: PANEL_PORT,
      nurDiesesGeraet: PANEL_BIND === '127.0.0.1' || PANEL_BIND === 'localhost',
      lan: lanAddresses(),
      pruefMinuten: CHECK_MINUTES
    });
  }
  if (method === 'GET' && p === '/api/apps') return json(200, { apps: state.apps.map(view) });
  if (method === 'GET' && p === '/api/log') return json(200, { lines: logs.get('panel') || [] });

  const body = method === 'GET' ? {} : parseJsonBody(headers, rawBody);

  if (p === '/api/apps') {
    if (method !== 'POST') throw new PanelError(405, 'Methode nicht erlaubt');
    const out = await addApp(body);
    return json(201, { app: view(out.app), message: out.message });
  }

  const m = /^\/api\/apps\/([a-z0-9-]+)(?:\/([a-z]+))?$/.exec(p);
  if (!m) throw new PanelError(404, 'Nicht gefunden: ' + p);
  const id = m[1];
  const action = m[2] || '';
  if (!findApp(id)) throw new PanelError(404, 'App nicht gefunden');

  if (method === 'GET' && action === 'log') return json(200, { lines: logs.get(id) || [] });

  if (!action) {
    if (method === 'PATCH') {
      const app = findApp(id);
      if (body.channel !== undefined) {
        if (body.channel !== 'stabil' && body.channel !== 'vorab') throw new PanelError(400, 'Kanal muss stabil oder vorab sein');
        if (body.channel !== app.channel) {
          app.channel = body.channel;
          app.latest = null;
          app.skipVersion = null;
          app.skipReason = null;
          addLog(id, 'Kanal: ' + (app.channel === 'vorab' ? 'Vorabversion' : 'Stabil'));
        }
      }
      if (body.autoUpdate !== undefined) {
        app.autoUpdate = body.autoUpdate === true;
        addLog(id, 'Automatisch aktualisieren: ' + (app.autoUpdate ? 'an' : 'aus'));
      }
      saveState();
      return json(200, { app: view(app), message: 'Gespeichert' });
    }
    if (method === 'DELETE') {
      await withApp(id, 'Wird entfernt …', async function (app) {
        await stopApp(app);
        state.apps = state.apps.filter(function (a) { return a !== app; });
        saveState();
        fs.rmSync(appDir(id), { recursive: true, force: true });
        logs.delete(id);
        panelLog('Entfernt: ' + app.repo);
      });
      return json(200, { message: 'Entfernt' });
    }
    throw new PanelError(405, 'Methode nicht erlaubt');
  }

  if (method !== 'POST') throw new PanelError(405, 'Methode nicht erlaubt');
  let message;
  switch (action) {
    case 'start':
      message = await withApp(id, 'Startet …', async function (app) {
        app.wantRunning = true;
        await startApp(app);
        return 'Gestartet';
      });
      break;
    case 'stop':
      message = await withApp(id, 'Stoppt …', async function (app) {
        app.wantRunning = false;
        await stopApp(app);
        return 'Gestoppt';
      });
      break;
    case 'restart':
      message = await withApp(id, 'Startet neu …', async function (app) {
        app.wantRunning = true;
        await stopApp(app);
        await startApp(app);
        return 'Neu gestartet';
      });
      break;
    case 'check':
      message = await withApp(id, 'Sucht nach Updates …', async function (app) {
        const rel = await checkApp(app);
        if (!rel) return noReleaseText(app);
        if (app.current && isNewer(rel.version, app.current.version)) return 'Update verfügbar: ' + rel.version;
        return 'Aktuell (' + rel.version + ')';
      }, 'checkError');
      break;
    case 'update':
      message = await withApp(id, 'Aktualisiert …', updateApp);
      break;
    case 'rollback':
      message = await withApp(id, 'Wechselt zurück …', rollbackApp);
      break;
    default:
      throw new PanelError(404, 'Unbekannte Aktion: ' + action);
  }
  return json(200, { app: view(findApp(id)), message: message });
}

function panelHandler(req, res) {
  if (!hostAllowed(req.headers.host)) {
    return send(res, 403, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Zugriff über diesen Hostnamen ist nicht erlaubt.');
  }
  readBody(req, res, function (body) {
    const url = new URL(req.url, 'http://localhost');
    panelRoute(req.method, url.pathname, req.headers, body).then(function (out) {
      send(res, out.status, out.headers, out.body);
    }, function (e) {
      if (!(e instanceof PanelError)) panelLog('Fehler: ' + (e && e.stack || e));
      const out = json(e instanceof PanelError ? e.status : 500, { error: errText(e) });
      send(res, out.status, out.headers, out.body);
    });
  });
}

// ===================================================================== Oberfläche: Seite

const FRONTEND = String.raw`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Server-Panel</title>
<style>
  :root {
    --bg: #f4f4f1; --card: #ffffff; --text: #1d1d1b; --muted: #6b6b66; --line: #e3e3de;
    --accent: #2f6f4f; --accent-text: #ffffff; --ok: #2f8a57; --bad: #c2412d; --warn: #b7791f;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #161615; --card: #20201e; --text: #ecece7; --muted: #9a9a93; --line: #33332f;
      --accent: #5fb487; --accent-text: #0f1a14; --ok: #5fb487; --bad: #e0745f; --warn: #e0a84f;
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, system-ui, sans-serif; background: var(--bg); color: var(--text); }
  main { max-width: 720px; margin: 0 auto; padding: 20px 16px 48px; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
  h1 { font-size: 1.4rem; margin: 0; }
  h2 { font-size: .8rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin: 0 0 12px; }
  h3 { font-size: 1.1rem; margin: 0; }
  a { color: var(--accent); }
  .sub { color: var(--muted); font-size: .85rem; margin-top: 4px; }
  .pill { display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 999px;
          background: var(--card); border: 1px solid var(--line); font-size: .85rem; white-space: nowrap; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); flex: none; }
  .pill.on .dot { background: var(--ok); }
  .pill.off .dot { background: var(--bad); }
  .pill.busy .dot { background: var(--warn); animation: blink 1s infinite; }
  @keyframes blink { 50% { opacity: .3; } }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 16px; margin-bottom: 16px; }
  form .row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 10px; }
  input[type=text], select { font: inherit; padding: 10px 12px; border-radius: 10px;
         border: 1px solid var(--line); background: var(--bg); color: var(--text); }
  input[type=text] { width: 100%; }
  label { display: inline-flex; align-items: center; gap: 8px; }
  input[type=checkbox] { width: 20px; height: 20px; accent-color: var(--accent); margin: 0; }
  button, .button { font: inherit; padding: 9px 14px; border-radius: 10px; border: 1px solid var(--line);
           background: var(--bg); color: var(--text); cursor: pointer; text-decoration: none; display: inline-block; }
  button.primary, .button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-text); font-weight: 600; }
  button.danger { color: var(--bad); }
  button:disabled { opacity: .45; cursor: not-allowed; }
  .hint { color: var(--muted); font-size: .85rem; margin: 10px 0 0; }
  .app-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
  .repo { font-size: .85rem; color: var(--muted); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 16px; margin: 0 0 14px; font-size: .92rem; align-items: center; }
  dt { color: var(--muted); }
  dd { margin: 0; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  dd select { padding: 6px 10px; }
  .new { color: var(--accent); font-weight: 600; }
  .error { color: var(--bad); background: color-mix(in srgb, var(--bad) 10%, transparent); padding: 10px 12px;
           border-radius: 10px; margin: 0 0 14px; font-size: .9rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  details { margin-top: 14px; }
  summary { cursor: pointer; color: var(--muted); font-size: .9rem; }
  pre { background: var(--bg); border: 1px solid var(--line); border-radius: 10px; padding: 10px; margin: 8px 0 0;
        max-height: 260px; overflow: auto; font-size: .78rem; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
  .empty { color: var(--muted); }
  .toast { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); max-width: 90vw;
           background: var(--text); color: var(--bg); padding: 10px 16px; border-radius: 10px; font-size: .9rem;
           opacity: 0; pointer-events: none; transition: opacity .2s; }
  .toast.show { opacity: 1; }
</style>
</head>
<body>
<main>
  <header>
    <div>
      <h1>Server-Panel</h1>
      <div id="panel-info" class="sub"></div>
    </div>
    <span id="conn" class="pill"><span class="dot"></span><span id="conn-text">Verbinde …</span></span>
  </header>

  <section class="card">
    <h2>Repo anbinden</h2>
    <form id="add-form">
      <input id="add-repo" type="text" placeholder="besitzer/repo oder GitHub-Link" autocomplete="off"
             autocapitalize="off" autocorrect="off" spellcheck="false">
      <div class="row">
        <label>Kanal
          <select id="add-channel">
            <option value="stabil">Stabil</option>
            <option value="vorab">Vorabversion</option>
          </select>
        </label>
        <label><input id="add-auto" type="checkbox" checked> Automatisch aktualisieren</label>
        <button id="add-btn" class="primary" type="submit">Anbinden</button>
      </div>
      <p class="hint">Das Repo muss öffentlich sein und Releases mit bundle.js, bundle.js.sha256 und host.json haben,
        wie die <a href="https://github.com/cloud7too9/Server-Panel_iPad/tree/aufgabenliste" target="_blank" rel="noopener">Aufgabenliste</a>.</p>
    </form>
  </section>

  <section id="empty" class="card empty" hidden>Noch keine Repos angebunden.</section>
  <div id="apps"></div>

  <section class="card">
    <details id="panel-log">
      <summary>Panel-Protokoll</summary>
      <pre id="panel-log-text"></pre>
    </details>
  </section>
</main>

<div id="toast" class="toast"></div>

<script>
(function () {
  var state = { apps: [], panel: null, sigs: {}, openLogs: {}, pending: {}, timer: null, pollError: null };
  var $ = function (id) { return document.getElementById(id); };

  var LABELS = {
    start: 'Startet …', stop: 'Stoppt …', restart: 'Startet neu …', check: 'Sucht nach Updates …',
    update: 'Aktualisiert …', rollback: 'Wechselt zurück …', remove: 'Wird entfernt …'
  };

  function api(method, url, body, timeoutMs) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, timeoutMs || 8000);
    var opts = { method: method, signal: ctrl.signal, cache: 'no-store', headers: {} };
    if (method !== 'GET') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body || {});
    }
    return fetch(url, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        clearTimeout(t);
        return { status: r.status, data: data };
      });
    }).catch(function () {
      clearTimeout(t);
      var err = new Error('Keine Verbindung zum Panel');
      err.network = true;
      throw err;
    });
  }

  function h(tag, props, children) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (typeof v === 'boolean') el[k] = v;
      else el.setAttribute(k, v);
    });
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.classList.remove('show'); }, 4500);
  }

  function setConnected(on) {
    $('conn').className = 'pill ' + (on ? 'on' : 'off');
    $('conn-text').textContent = on ? 'Verbunden' : 'Getrennt';
  }

  function when(iso) {
    if (!iso) return 'noch nie';
    var d = new Date(iso);
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var time = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return d.toDateString() === new Date().toDateString() ? 'heute ' + time : pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '. ' + time;
  }

  function appUrl(port, host) {
    return location.protocol + '//' + (host || location.hostname) + ':' + port + '/';
  }

  // ---------------------------------------------------------- Laden

  function loadPanel() {
    return api('GET', '/api/panel').then(function (r) {
      state.panel = r.data;
      var p = r.data;
      $('panel-info').textContent = 'Version ' + p.version + ' · Node ' + p.node + ' · ' +
        (p.pruefMinuten > 0 ? 'sucht alle ' + p.pruefMinuten + ' min nach Updates' : 'automatische Suche aus') +
        (p.nurDiesesGeraet ? ' · nur auf diesem Gerät erreichbar' : '');
    });
  }

  function refresh() {
    clearTimeout(state.timer);
    return api('GET', '/api/apps').then(function (r) {
      if (r.status !== 200) throw new Error(r.data.error || 'Fehler ' + r.status);
      setConnected(true);
      if (!state.panel) loadPanel().catch(function () {});
      state.apps = r.data.apps;
      state.pollError = null;
      render();
      return refreshLogs();
    }).catch(function (e) {
      if (e.network) return setConnected(false);
      if (e.message !== state.pollError) toast(e.message);
      state.pollError = e.message;
    }).then(function () {
      var busy = state.apps.some(function (a) { return a.busy; });
      state.timer = setTimeout(refresh, busy ? 1000 : 4000);
    });
  }

  function refreshLogs() {
    var jobs = Object.keys(state.openLogs).map(function (id) {
      var url = id === 'panel' ? '/api/log' : '/api/apps/' + encodeURIComponent(id) + '/log';
      return api('GET', url).then(function (r) {
        var pre = id === 'panel' ? $('panel-log-text') : document.querySelector('[data-log="' + id + '"]');
        if (!pre || r.status !== 200) return;
        var atBottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 4;
        var text = r.data.lines.length ? r.data.lines.join('\n') : 'Noch keine Einträge.';
        if (pre.textContent !== text) {
          pre.textContent = text;
          if (atBottom) pre.scrollTop = pre.scrollHeight;
        }
      }).catch(function () {});
    });
    return Promise.all(jobs);
  }

  // ---------------------------------------------------------- Aktionen

  function act(app, action, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    state.pending[app.id] = LABELS[action];
    render();
    var url = '/api/apps/' + encodeURIComponent(app.id) + (action === 'remove' ? '' : '/' + action);
    api(action === 'remove' ? 'DELETE' : 'POST', url, {}, 180000).then(function (r) {
      toast(r.status >= 400 ? (r.data.error || 'Fehler ' + r.status) : (r.data.message || 'Erledigt'));
    }, function (e) {
      toast(e.message);
    }).then(function () {
      delete state.pending[app.id];
      if (action === 'remove') delete state.openLogs[app.id];
      refresh();
    });
    setTimeout(refresh, 300);
  }

  function patch(app, changes, then) {
    api('PATCH', '/api/apps/' + encodeURIComponent(app.id), changes).then(function (r) {
      if (r.status >= 400) toast(r.data.error || 'Fehler ' + r.status);
      else if (then) return then();
    }, function (e) { toast(e.message); }).then(refresh);
  }

  $('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var repo = $('add-repo').value.trim();
    if (!repo) return;
    var btn = $('add-btn');
    btn.disabled = true;
    btn.textContent = 'Lade Release …';
    api('POST', '/api/apps', { repo: repo, channel: $('add-channel').value, autoUpdate: $('add-auto').checked }, 180000)
      .then(function (r) {
        if (r.status >= 400) return toast(r.data.error || 'Fehler ' + r.status);
        $('add-repo').value = '';
        toast(r.data.message);
      }, function (e) { toast(e.message); })
      .then(function () {
        btn.disabled = false;
        btn.textContent = 'Anbinden';
        refresh();
      });
  });

  $('panel-log').addEventListener('toggle', function () {
    if (this.open) state.openLogs.panel = true; else delete state.openLogs.panel;
    refreshLogs();
  });

  // ---------------------------------------------------------- Anzeige

  function render() {
    var box = $('apps');
    $('empty').hidden = state.apps.length > 0;
    var ids = state.apps.map(function (a) { return a.id; });
    Array.prototype.slice.call(box.children).forEach(function (el) {
      if (ids.indexOf(el.getAttribute('data-id')) === -1) {
        box.removeChild(el);
        delete state.sigs[el.getAttribute('data-id')];
      }
    });
    state.apps.forEach(function (app) {
      var sig = JSON.stringify(app) + '|' + (state.pending[app.id] || '') + '|' + JSON.stringify(state.panel && state.panel.lan);
      var old = box.querySelector('[data-id="' + app.id + '"]');
      if (old && state.sigs[app.id] === sig) return;
      var card = renderApp(app);
      if (old) box.replaceChild(card, old); else box.appendChild(card);
      state.sigs[app.id] = sig;
    });
  }

  function renderApp(app) {
    var busy = app.busy || state.pending[app.id];
    var cur = app.current;
    var pill;
    if (busy) pill = ['busy', busy];
    else if (app.running) pill = ['on', 'Läuft'];
    else if (app.wantRunning) pill = ['off', 'Fehler'];
    else pill = ['', 'Gestoppt'];

    var version = cur ? cur.version + (cur.prerelease ? ' (Vorabversion)' : '') + (cur.commit ? ' · Commit ' + cur.commit : '') : '–';

    var latest;
    if (!app.latest) latest = h('span', { text: app.lastCheck ? 'kein passendes Release' : 'noch nicht gesucht' });
    else if (app.updateAvailable) {
      latest = h('span', { class: 'new', text: app.latest.version + (app.latest.prerelease ? ' (Vorabversion)' : '') + ' – Update verfügbar' });
      if (app.skipVersion === app.latest.version) {
        latest.textContent += app.skipReason === 'zurueck'
          ? ' (du bist zurückgewechselt, wird nicht automatisch installiert)'
          : ' (startete nicht, wird nicht automatisch installiert)';
      }
    } else latest = h('span', { text: app.latest.version + ' – aktuell' });

    var address = null;
    if (cur) {
      var links = [h('a', { href: appUrl(cur.port), target: '_blank', rel: 'noopener', text: appUrl(cur.port) })];
      var lan = (state.panel && state.panel.lan) || [];
      if (lan.length && lan.indexOf(location.hostname) === -1) {
        links.push(h('br'), h('span', { class: 'repo', text: 'Im WLAN: ' + lan.map(function (ip) { return appUrl(cur.port, ip); }).join(', ') }));
      }
      address = h('dd', null, links);
    }

    var channel = h('select', { disabled: !!busy, onchange: function () {
      patch(app, { channel: this.value }, function () { act(app, 'check'); });
    } }, [
      h('option', { value: 'stabil', text: 'Stabil' }),
      h('option', { value: 'vorab', text: 'Vorabversion' })
    ]);
    channel.value = app.channel;

    var auto = h('input', { type: 'checkbox', checked: app.autoUpdate, disabled: !!busy, onchange: function () {
      patch(app, { autoUpdate: this.checked });
    } });

    var b = function (label, action, opts) {
      opts = opts || {};
      return h('button', { class: opts.cls || null, disabled: !!busy, text: label, onclick: function () { act(app, action, opts.confirm); } });
    };
    var actions = [];
    if (app.running && cur) actions.push(h('a', { class: 'button primary', href: appUrl(cur.port), target: '_blank', rel: 'noopener', text: 'Öffnen' }));
    if (app.updateAvailable) actions.push(b('Aktualisieren auf ' + app.latest.version, 'update', { cls: app.running ? null : 'primary' }));
    actions.push(b('Nach Updates suchen', 'check'));
    if (app.running) {
      actions.push(b('Neu starten', 'restart'));
      actions.push(b('Stoppen', 'stop'));
    } else {
      actions.push(b('Starten', 'start', { cls: app.updateAvailable ? null : 'primary' }));
    }
    if (app.previous) {
      actions.push(b('Zurück zu ' + app.previous.version, 'rollback', {
        confirm: 'Zurück zu Version ' + app.previous.version + '? Die App startet dabei neu.'
      }));
    }
    actions.push(b('Entfernen', 'remove', {
      cls: 'danger',
      confirm: app.name + ' entfernen? Die gespeicherten Daten der App werden dabei gelöscht.'
    }));

    var log = h('details', { ontoggle: function () {
      if (this.open) state.openLogs[app.id] = true; else delete state.openLogs[app.id];
      refreshLogs();
    } }, [
      h('summary', { text: 'Protokoll' }),
      h('pre', { 'data-log': app.id, text: 'Lade …' })
    ]);
    if (state.openLogs[app.id]) log.open = true;

    return h('section', { class: 'card', 'data-id': app.id }, [
      h('div', { class: 'app-head' }, [
        h('div', null, [
          h('h3', { text: app.name }),
          h('a', { class: 'repo', href: 'https://github.com/' + app.repo, target: '_blank', rel: 'noopener', text: app.repo })
        ]),
        h('span', { class: 'pill ' + pill[0] }, [h('span', { class: 'dot' }), pill[1]])
      ]),
      app.error ? h('p', { class: 'error', text: app.error }) : null,
      h('dl', null, [
        h('dt', { text: 'Version' }), h('dd', { text: version }),
        h('dt', { text: 'Neueste' }), h('dd', null, [latest]),
        h('dt', { text: 'Zuletzt gesucht' }), h('dd', null, [
          when(app.lastCheck),
          app.checkError ? h('span', { class: 'repo', text: ' – fehlgeschlagen: ' + app.checkError }) : null
        ]),
        cur ? h('dt', { text: 'Adresse' }) : null, address,
        h('dt', { text: 'Kanal' }), h('dd', null, [channel]),
        h('dt', { text: 'Auto-Update' }), h('dd', null, [h('label', null, [auto, 'Neue Versionen selbst installieren'])])
      ]),
      h('div', { class: 'actions' }, actions),
      log
    ]);
  }

  loadPanel().catch(function () {});
  refresh();
})();
</script>
</body>
</html>`;

// ===================================================================== Start

function main() {
  loadState();

  // Ein Fehler in einer App soll nicht das ganze Panel beenden
  process.on('uncaughtException', function (e) {
    panelLog('Unbehandelter Fehler, Panel läuft weiter: ' + (e && e.stack || e));
  });
  process.on('unhandledRejection', function (e) {
    panelLog('Unbehandelter Fehler, Panel läuft weiter: ' + (e && e.stack || e));
  });

  const server = http.createServer(panelHandler);
  server.on('error', function (e) {
    panelLog(e.code === 'EADDRINUSE'
      ? 'Port ' + PANEL_PORT + ' ist belegt. Läuft das Panel schon?'
      : 'Serverfehler: ' + errText(e));
    if (e.code === 'EADDRINUSE') process.exit(1);
  });
  server.listen(PANEL_PORT, PANEL_BIND, function () {
    panelLog(PANEL.name + ' ' + PANEL.version + ' läuft, Daten in ' + DATA_DIR);
    panelLog('Öffnen: http://localhost:' + PANEL_PORT + '/');
    if (PANEL_BIND !== '127.0.0.1' && PANEL_BIND !== 'localhost') {
      lanAddresses().forEach(function (ip) { panelLog('Im WLAN: http://' + ip + ':' + PANEL_PORT + '/'); });
    }
  });

  // Apps starten, die beim letzten Mal liefen; danach nach Updates suchen
  const starts = state.apps.filter(function (a) { return a.wantRunning; }).map(function (a) {
    return withApp(a.id, 'Startet …', startApp).catch(function (e) {
      addLog(a.id, 'Start fehlgeschlagen: ' + errText(e));
    });
  });
  Promise.all(starts).then(function () {
    if (CHECK_MINUTES > 0) {
      autoCheck();
      setInterval(autoCheck, CHECK_MINUTES * 60 * 1000);
    }
  });
}

// Tests setzen global.__PANEL_NO_START__, um nur die Hilfsfunktionen zu laden
if (!global.__PANEL_NO_START__) main();

module.exports = { parseRepo: parseRepo, repoId: repoId, isNewer: isNewer, hostAllowed: hostAllowed };
