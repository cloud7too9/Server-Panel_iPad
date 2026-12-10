'use strict';
/*
 * Test-App für den iPad-Host – Frontend und Backend in einer Datei.
 * Keine Abhängigkeiten, Ziel: Node 18 (Node.js Lab auf dem iPad).
 *
 * Auf dem iPad startet der Launcher das gebaute Release.
 * Lokal zum Entwickeln:  node app.js   →  http://localhost:3001/
 *
 * Backend-Vertrag (für das Server-Panel, github.com/cloud7too9/Server-Panel_iPad):
 *   module.exports = { name, version, init(ctx), handle(req), stop() }
 *   ctx = { dataDir, log }
 *   req = { method, path, query, headers, body (Buffer) }
 *   handle() liefert { status, headers, body }
 *   stop() ist optional: Das Panel ruft es vor einem Update oder beim Stoppen auf.
 * Ohne Host (global.__IPAD_HOST__ nicht gesetzt) startet die Datei selbst einen Server.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Die Version setzt der Release-Workflow aus package.json ein.
/* global __APP_VERSION__ */
const APP = { name: 'testapp', version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev' };
const PORT = parseInt(process.env.PORT || '3001', 10);
const MAX_BODY = 1024 * 1024; // 1 MB, wie im Host geplant

// ===================================================================== Speicher

// JSON-Dateien mit atomarem Schreiben (tmp + fsync + rename)
// und einer Warteschlange pro Datei, damit Änderungen nie verschränkt laufen.
function createStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const queues = new Map();

  function file(name) { return path.join(dir, name + '.json'); }

  function read(name, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file(name), 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT') return JSON.parse(JSON.stringify(fallback));
      throw e;
    }
  }

  function writeAtomic(name, value) {
    const target = file(name);
    const tmp = target + '.tmp';
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeSync(fd, JSON.stringify(value, null, 2));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, target);
  }

  // Lesen → ändern → schreiben. Wirft fn einen Fehler, wird nichts geschrieben.
  function update(name, fallback, fn) {
    const prev = queues.get(name) || Promise.resolve();
    const next = prev.then(function () {
      const data = read(name, fallback);
      const result = fn(data);
      writeAtomic(name, data);
      return result;
    });
    queues.set(name, next.catch(function () {}));
    return next;
  }

  return { read: read, update: update };
}

// ===================================================================== Backend

const EMPTY_TODOS = { revision: 0, items: [] };
const EMPTY_META = { firstStart: null, starts: 0, lastStart: null };

let store = null;
let log = console.log;
let startedAt = Date.now();
let pauseTimer = null;
const pauses = [];

class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

function json(status, obj) {
  return {
    status: status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(obj)
  };
}

function header(req, name) {
  const h = req.headers || {};
  if (h[name] !== undefined) return h[name];
  const key = Object.keys(h).find(function (k) { return k.toLowerCase() === name; });
  return key === undefined ? undefined : h[key];
}

// Schutz vor CSRF: Ein Formular oder fetch() von einer fremden Seite darf nur
// "einfache" Content-Types senden (z. B. text/plain), ohne dass der Browser vorher
// nachfragt. application/json erzwingt diese Nachfrage (Preflight), und die
// beantwortet der Server nicht – fremde Seiten kommen so nicht durch.
function parseBody(req) {
  const type = String(header(req, 'content-type') || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'Content-Type muss application/json sein');
  if (!req.body || !req.body.length) return {};
  try {
    return JSON.parse(req.body.toString('utf8'));
  } catch (e) {
    throw new HttpError(400, 'Ungültiges JSON');
  }
}

function cleanText(text) {
  if (typeof text !== 'string') throw new HttpError(400, 'Text fehlt');
  const t = text.trim();
  if (!t) throw new HttpError(400, 'Text ist leer');
  if (t.length > 200) throw new HttpError(400, 'Text ist länger als 200 Zeichen');
  return t;
}

async function init(ctx) {
  log = ctx.log || console.log;
  store = createStore(ctx.dataDir);
  startedAt = Date.now();

  await store.update('meta', EMPTY_META, function (m) {
    if (!m.firstStart) m.firstStart = new Date().toISOString();
    m.starts += 1;
    m.lastStart = new Date().toISOString();
  });

  // Erkennt Pausen durch iPadOS (Hintergrund, Sperre)
  let last = Date.now();
  clearInterval(pauseTimer);
  pauseTimer = setInterval(function () {
    const now = Date.now();
    const gap = now - last;
    if (gap > 6000) {
      pauses.push({ ab: new Date(last).toISOString(), sekunden: Math.round(gap / 1000) });
      if (pauses.length > 20) pauses.shift();
      log('Pause erkannt: ' + Math.round(gap / 1000) + ' s');
    }
    last = now;
  }, 2000);

  log(APP.name + ' ' + APP.version + ' bereit, Daten in ' + ctx.dataDir);
}

// Vom Panel vor einem Update oder beim Stoppen aufgerufen: Timer beenden,
// damit die alte Version nicht im Hintergrund weiterläuft.
async function stop() {
  clearInterval(pauseTimer);
  pauseTimer = null;
  log(APP.name + ' ' + APP.version + ' gestoppt');
}

async function handle(req) {
  try {
    return await route(req);
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, Object.assign({ error: e.message }, e.extra || {}));
    log('Fehler: ' + (e && e.stack || e));
    return json(500, { error: 'Interner Fehler' });
  }
}

async function route(req) {
  const m = req.method;
  const p = req.path;

  if (m === 'GET' && (p === '/' || p === '/index.html')) {
    return {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      body: FRONTEND
    };
  }

  if (m === 'GET' && p === '/api/health') {
    return json(200, {
      ok: true,
      app: APP.name,
      version: APP.version,
      node: process.version,
      laufzeitSek: Math.round((Date.now() - startedAt) / 1000),
      serverZeit: new Date().toISOString(),
      revision: store.read('todos', EMPTY_TODOS).revision,
      pausen: pauses.slice(-5)
    });
  }

  if (m === 'GET' && p === '/api/info') {
    return json(200, { app: APP, meta: store.read('meta', EMPTY_META), pausen: pauses });
  }

  if (p === '/api/todos') {
    if (m === 'GET') return json(200, store.read('todos', EMPTY_TODOS));

    if (m === 'POST') {
      const body = parseBody(req);
      const text = cleanText(body.text);
      const id = body.id;
      if (typeof id !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(id)) throw new HttpError(400, 'Ungültige ID');

      return store.update('todos', EMPTY_TODOS, function (data) {
        const existing = data.items.find(function (i) { return i.id === id; });
        // Gleiche ID nochmal gesendet (z. B. nach Verbindungsabbruch): kein Duplikat
        if (existing) return json(200, { item: existing, revision: data.revision, wiederholt: true });
        const now = new Date().toISOString();
        const item = { id: id, text: text, erledigt: false, version: 1, erstellt: now, geaendert: now };
        data.items.push(item);
        data.revision += 1;
        return json(201, { item: item, revision: data.revision });
      });
    }
    throw new HttpError(405, 'Methode nicht erlaubt');
  }

  const match = /^\/api\/todos\/([A-Za-z0-9-]{8,64})$/.exec(p);
  if (match) {
    const id = match[1];

    if (m === 'PATCH') {
      const body = parseBody(req);
      return store.update('todos', EMPTY_TODOS, function (data) {
        const item = data.items.find(function (i) { return i.id === id; });
        if (!item) throw new HttpError(404, 'Eintrag nicht gefunden');
        if (body.version !== item.version) {
          throw new HttpError(409, 'Eintrag wurde inzwischen geändert', { item: item });
        }
        if (typeof body.erledigt === 'boolean') item.erledigt = body.erledigt;
        if (body.text !== undefined) item.text = cleanText(body.text);
        item.version += 1;
        item.geaendert = new Date().toISOString();
        data.revision += 1;
        return json(200, { item: item, revision: data.revision });
      });
    }

    if (m === 'DELETE') {
      return store.update('todos', EMPTY_TODOS, function (data) {
        const idx = data.items.findIndex(function (i) { return i.id === id; });
        // Schon gelöscht (z. B. wiederholte Anfrage): trotzdem Erfolg
        if (idx === -1) return json(200, { geloescht: false, revision: data.revision });
        data.items.splice(idx, 1);
        data.revision += 1;
        return json(200, { geloescht: true, revision: data.revision });
      });
    }
    throw new HttpError(405, 'Methode nicht erlaubt');
  }

  throw new HttpError(404, 'Nicht gefunden: ' + p);
}

// ===================================================================== Frontend

const FRONTEND = String.raw`<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test-App · iPad-Host</title>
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
  main { max-width: 640px; margin: 0 auto; padding: 20px 16px 48px; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
  h1 { font-size: 1.4rem; margin: 0; }
  h2 { font-size: .8rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin: 0 0 12px; }
  .pill { display: inline-flex; align-items: center; gap: 8px; padding: 6px 12px; border-radius: 999px;
          background: var(--card); border: 1px solid var(--line); font-size: .85rem; white-space: nowrap; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); }
  .pill.on .dot { background: var(--ok); }
  .pill.off .dot { background: var(--bad); }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 14px; padding: 16px; margin-bottom: 16px; }
  form { display: flex; gap: 8px; margin-bottom: 12px; }
  input[type=text] { flex: 1; min-width: 0; font: inherit; padding: 10px 12px; border-radius: 10px;
                     border: 1px solid var(--line); background: var(--bg); color: var(--text); }
  button { font: inherit; padding: 10px 14px; border-radius: 10px; border: 1px solid var(--line);
           background: var(--bg); color: var(--text); cursor: pointer; }
  button.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-text); font-weight: 600; }
  button:disabled { opacity: .45; cursor: not-allowed; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid var(--line); }
  li:first-child { border-top: none; }
  li input { width: 20px; height: 20px; accent-color: var(--accent); }
  li span { flex: 1; overflow-wrap: anywhere; }
  li.done span { text-decoration: line-through; color: var(--muted); }
  li button { padding: 6px 10px; font-size: .85rem; }
  .empty { color: var(--muted); padding: 8px 0; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 6px 16px; margin: 0; font-size: .9rem; }
  dt { color: var(--muted); }
  dd { margin: 0; font-variant-numeric: tabular-nums; }
  .toast { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); max-width: 90vw;
           background: var(--text); color: var(--bg); padding: 10px 16px; border-radius: 10px; font-size: .9rem;
           opacity: 0; pointer-events: none; transition: opacity .2s; }
  .toast.show { opacity: 1; }
  .overlay { position: fixed; inset: 0; background: rgba(0,0,0,.55); display: none; align-items: center;
             justify-content: center; padding: 20px; }
  .overlay.show { display: flex; }
  .dialog { background: var(--card); border-radius: 16px; padding: 22px; max-width: 380px; width: 100%; }
  .dialog h3 { margin: 0 0 8px; font-size: 1.15rem; }
  .dialog p { margin: 0 0 18px; color: var(--muted); line-height: 1.45; }
  .dialog .actions { display: flex; flex-direction: column; gap: 10px; }
  .dialog small { color: var(--muted); display: block; margin-top: -4px; }
  .dialog .status { min-height: 1.3em; margin-top: 12px; font-size: .9rem; color: var(--warn); }
</style>
</head>
<body>
<main>
  <header>
    <h1>Test-App</h1>
    <span id="conn" class="pill"><span class="dot"></span><span id="conn-text">Verbinde…</span></span>
  </header>

  <section class="card">
    <h2>Aufgaben</h2>
    <form id="add-form">
      <input id="add-text" type="text" placeholder="Neue Aufgabe" maxlength="200" autocomplete="off">
      <button class="primary" type="submit">Hinzufügen</button>
    </form>
    <ul id="list"></ul>
  </section>

  <section class="card">
    <h2>Server</h2>
    <dl>
      <dt>App</dt><dd id="i-app">–</dd>
      <dt>Node</dt><dd id="i-node">–</dd>
      <dt>Läuft seit</dt><dd id="i-up">–</dd>
      <dt>Revision</dt><dd id="i-rev">–</dd>
      <dt>Pausen</dt><dd id="i-pauses">–</dd>
    </dl>
  </section>
</main>

<div id="overlay" class="overlay">
  <div class="dialog" role="alertdialog" aria-labelledby="ov-title">
    <h3 id="ov-title">Verbindung verloren</h3>
    <p>Der Server auf dem iPad antwortet nicht. Vielleicht ist Node.js Lab im Hintergrund oder das iPad gesperrt.</p>
    <div class="actions">
      <button id="reconnect" class="primary">Erneut verbinden</button>
      <button disabled>Offline weiterarbeiten</button>
      <small>Offline-Modus folgt in einer späteren Version.</small>
    </div>
    <div id="ov-status" class="status"></div>
  </div>
</div>

<div id="toast" class="toast"></div>

<script>
(function () {
  var state = { connected: false, revision: -1, items: [], timer: null, pendingAdd: null, pollError: null };
  var $ = function (id) { return document.getElementById(id); };

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    // randomUUID gibt es nur über HTTPS – im lokalen Netz daher Ersatz
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function api(method, url, body) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, 5000);
    return fetch(url, {
      method: method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      cache: 'no-store'
    }).then(function (r) {
      clearTimeout(t);
      return r.json().catch(function () { return {}; }).then(function (data) {
        return { status: r.status, data: data };
      });
    }, function () {
      clearTimeout(t);
      var err = new Error('Netzwerk');
      err.network = true;
      throw err;
    });
  }

  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.classList.remove('show'); }, 3000);
  }

  function setConnected(on) {
    state.connected = on;
    $('conn').className = 'pill ' + (on ? 'on' : 'off');
    $('conn-text').textContent = on ? 'Verbunden' : 'Getrennt';
  }

  function formatUptime(s) {
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return (h ? h + ' h ' : '') + m + ' min ' + (s % 60) + ' s';
  }

  // ---------------------------------------------------------- Verbindung

  function connectionLost() {
    if (!state.connected && $('overlay').classList.contains('show')) return;
    setConnected(false);
    clearTimeout(state.timer);
    $('ov-status').textContent = '';
    $('overlay').classList.add('show');
  }

  // Server hat geantwortet, aber mit einem Fehlerstatus (z. B. 500)
  function serverError(r) {
    var err = new Error((r.data && r.data.error) || ('Serverfehler ' + r.status));
    err.server = true;
    return err;
  }

  function errorText(err) {
    return err && err.server ? err.message : 'Unerwarteter Fehler';
  }

  function handleError(err) {
    if (err && err.network) connectionLost();
    else toast(errorText(err));
  }

  // Läuft immer weiter, außer bei Verbindungsverlust: Dann übernimmt "Erneut verbinden".
  function poll() {
    clearTimeout(state.timer);
    return api('GET', '/api/health').then(function (r) {
      if (r.status !== 200) throw serverError(r);
      setConnected(true);
      renderInfo(r.data);
      if (r.data.revision !== state.revision) return loadTodos();
    }).then(function () {
      state.pollError = null;
      return true;
    }, function (err) {
      if (err && err.network) {
        connectionLost();
        return false;
      }
      // Gleichen Fehler nicht alle 3 Sekunden erneut melden
      var text = errorText(err);
      if (text !== state.pollError) toast(text);
      state.pollError = text;
      return true;
    }).then(function (weiter) {
      if (weiter) state.timer = setTimeout(poll, 3000);
    });
  }

  $('reconnect').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    $('ov-status').textContent = 'Verbinde…';
    api('GET', '/api/health').then(function () {
      $('overlay').classList.remove('show');
      state.revision = -1;
      return poll();
    }, function () {
      $('ov-status').textContent = 'Keine Verbindung. Bitte später erneut versuchen.';
    }).then(function () { btn.disabled = false; });
  });

  // ---------------------------------------------------------- Daten

  function loadTodos() {
    return api('GET', '/api/todos').then(function (r) {
      // Bei einem Fehler die alte Liste stehen lassen statt sie zu leeren
      if (r.status !== 200) throw serverError(r);
      state.items = r.data.items || [];
      state.revision = r.data.revision;
      renderList();
      $('i-rev').textContent = state.revision;
    });
  }

  $('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = $('add-text').value.trim();
    if (!text) return;
    // Gleicher Text nach einem Abbruch → gleiche ID, damit kein Duplikat entsteht
    if (!state.pendingAdd || state.pendingAdd.text !== text) state.pendingAdd = { id: newId(), text: text };
    api('POST', '/api/todos', state.pendingAdd).then(function (r) {
      if (r.status >= 400) return toast(r.data.error || 'Fehler');
      if (r.data.wiederholt) toast('War schon gespeichert – kein Duplikat angelegt');
      state.pendingAdd = null;
      $('add-text').value = '';
      return loadTodos();
    }).catch(handleError);
  });

  function toggle(item, done) {
    api('PATCH', '/api/todos/' + item.id, { erledigt: done, version: item.version }).then(function (r) {
      if (r.status === 409) toast('Wurde auf einem anderen Gerät geändert – Liste aktualisiert');
      else if (r.status >= 400) toast(r.data.error || 'Fehler');
      return loadTodos();
    }).catch(handleError);
  }

  function remove(item) {
    api('DELETE', '/api/todos/' + item.id).then(function () {
      return loadTodos();
    }).catch(handleError);
  }

  // ---------------------------------------------------------- Anzeige

  function renderList() {
    var list = $('list');
    list.textContent = '';
    if (!state.items.length) {
      var empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'Noch keine Aufgaben. Leg eine an und öffne die Seite auf einem zweiten Gerät.';
      list.appendChild(empty);
      return;
    }
    state.items.forEach(function (item) {
      var li = document.createElement('li');
      if (item.erledigt) li.className = 'done';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = item.erledigt;
      cb.addEventListener('change', function () { toggle(item, cb.checked); });
      var span = document.createElement('span');
      span.textContent = item.text;
      var del = document.createElement('button');
      del.textContent = 'Löschen';
      del.addEventListener('click', function () { remove(item); });
      li.appendChild(cb);
      li.appendChild(span);
      li.appendChild(del);
      list.appendChild(li);
    });
  }

  function renderInfo(h) {
    $('i-app').textContent = h.app + ' ' + h.version;
    $('i-node').textContent = h.node;
    $('i-up').textContent = formatUptime(h.laufzeitSek);
    $('i-rev').textContent = h.revision;
    $('i-pauses').textContent = h.pausen && h.pausen.length
      ? h.pausen.map(function (p) {
          return new Date(p.ab).toLocaleTimeString('de-DE') + ' (' + p.sekunden + ' s)';
        }).join(', ')
      : 'keine';
  }

  poll();
})();
</script>
</body>
</html>`;

// ===================================================================== Eigenständiger Start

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

function startStandalone() {
  const ts = function () { return new Date().toLocaleTimeString('de-DE'); };
  const standaloneLog = function (msg) { console.log('[' + ts() + '] ' + msg); };
  const dataDir = path.join(__dirname, 'data', APP.name);

  init({ dataDir: dataDir, log: standaloneLog }).then(function () {
    const server = http.createServer(function (req, res) {
      const chunks = [];
      let size = 0;
      let tooLarge = false;

      req.on('data', function (c) {
        if (tooLarge) return;
        size += c.length;
        if (size > MAX_BODY) {
          tooLarge = true;
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Anfrage größer als 1 MB' }));
          req.destroy();
        } else {
          chunks.push(c);
        }
      });

      req.on('end', function () {
        if (tooLarge) return;
        const url = new URL(req.url, 'http://localhost');
        const query = {};
        url.searchParams.forEach(function (v, k) { query[k] = v; });
        handle({
          method: req.method,
          path: url.pathname,
          query: query,
          headers: req.headers,
          body: Buffer.concat(chunks)
        }).then(function (out) {
          if (url.pathname !== '/api/health') {
            standaloneLog(req.method + ' ' + url.pathname + ' → ' + out.status + ' (' + req.socket.remoteAddress + ')');
          }
          res.writeHead(out.status, out.headers || {});
          res.end(out.body == null ? '' : out.body);
        });
      });
    });

    server.on('error', function (e) {
      standaloneLog(e.code === 'EADDRINUSE'
        ? 'Port ' + PORT + ' ist belegt – läuft noch ein anderes Skript?'
        : 'Serverfehler: ' + e.message);
    });

    server.listen(PORT, '0.0.0.0', function () {
      standaloneLog('Server läuft auf Port ' + PORT);
      lanAddresses().forEach(function (ip) { standaloneLog('Öffnen: http://' + ip + ':' + PORT + '/'); });
    });
  }).catch(function (e) {
    standaloneLog('Start fehlgeschlagen: ' + (e && e.stack || e));
  });
}

module.exports = { name: APP.name, version: APP.version, init: init, handle: handle, stop: stop };

if (!global.__IPAD_HOST__) startStandalone();
