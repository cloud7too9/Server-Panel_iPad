// Server-Panel für das iPad – eine Datei, keine Abhängigkeiten, Node 18 (Node.js Lab).
// Start: node panel.js  →  http://localhost:3000/   Daten: panel-data/ neben dieser Datei.
// Erzeugt mit `npm run build` aus backend/ und frontend/ – nicht von Hand bearbeiten.
"use strict";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// backend/start-context.js
var require_start_context = __commonJS({
  "backend/start-context.js"(exports2, module2) {
    "use strict";
    var FRONTEND_HTML = `<!doctype html>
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
(() => {
  // frontend/scripts/state.js
  var state = { apps: [], panel: null, sigs: {}, openLogs: {}, pending: {}, timer: null, pollError: null };
  function getState() {
    return state;
  }

  // frontend/scripts/dom.js
  function $(id) {
    return document.getElementById(id);
  }
  function h(tag, props, children) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function(k) {
      var v = props[k];
      if (v === null || v === void 0 || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (typeof v === "boolean") el[k] = v;
      else el.setAttribute(k, v);
    });
    (children || []).forEach(function(c) {
      if (c === null || c === void 0 || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  }

  // frontend/scripts/api.js
  function api(method, url, body, timeoutMs) {
    var ctrl = new AbortController();
    var t = setTimeout(function() {
      ctrl.abort();
    }, timeoutMs || 8e3);
    var opts = { method, signal: ctrl.signal, cache: "no-store", headers: {} };
    if (method !== "GET") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body || {});
    }
    return fetch(url, opts).then(function(r) {
      return r.json().catch(function() {
        return {};
      }).then(function(data) {
        clearTimeout(t);
        return { status: r.status, data };
      });
    }).catch(function() {
      clearTimeout(t);
      var err = new Error("Keine Verbindung zum Panel");
      err.network = true;
      throw err;
    });
  }

  // frontend/components/connection.js
  function setConnected(on) {
    $("conn").className = "pill " + (on ? "on" : "off");
    $("conn-text").textContent = on ? "Verbunden" : "Getrennt";
  }

  // frontend/components/toast.js
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(function() {
      el.classList.remove("show");
    }, 4500);
  }

  // frontend/components/logs.js
  function refreshLogs() {
    var state3 = getState();
    var jobs = Object.keys(state3.openLogs).map(function(id) {
      var url = id === "panel" ? "/api/log" : "/api/apps/" + encodeURIComponent(id) + "/log";
      return api("GET", url).then(function(r) {
        var pre = id === "panel" ? $("panel-log-text") : document.querySelector('[data-log="' + id + '"]');
        if (!pre || r.status !== 200) return;
        var atBottom = pre.scrollTop + pre.clientHeight >= pre.scrollHeight - 4;
        var text = r.data.lines.length ? r.data.lines.join("\\n") : "Noch keine Einträge.";
        if (pre.textContent !== text) {
          pre.textContent = text;
          if (atBottom) pre.scrollTop = pre.scrollHeight;
        }
      }).catch(function() {
      });
    });
    return Promise.all(jobs);
  }

  // frontend/scripts/polling.js
  function createPolling(deps) {
    var state3 = getState();
    var render2 = deps.render;
    function loadPanel() {
      return api("GET", "/api/panel").then(function(r) {
        state3.panel = r.data;
        var p = r.data;
        $("panel-info").textContent = "Version " + p.version + " · Node " + p.node + " · " + (p.pruefMinuten > 0 ? "sucht alle " + p.pruefMinuten + " min nach Updates" : "automatische Suche aus") + (p.nurDiesesGeraet ? " · nur auf diesem Gerät erreichbar" : "");
      });
    }
    function refresh() {
      clearTimeout(state3.timer);
      return api("GET", "/api/apps").then(function(r) {
        if (r.status !== 200) throw new Error(r.data.error || "Fehler " + r.status);
        setConnected(true);
        if (!state3.panel) loadPanel().catch(function() {
        });
        state3.apps = r.data.apps;
        state3.pollError = null;
        render2();
        return refreshLogs();
      }).catch(function(e) {
        if (e.network) return setConnected(false);
        if (e.message !== state3.pollError) toast(e.message);
        state3.pollError = e.message;
      }).then(function() {
        var busy = state3.apps.some(function(a) {
          return a.busy;
        });
        state3.timer = setTimeout(refresh, busy ? 1e3 : 4e3);
      });
    }
    return { loadPanel, refresh };
  }

  // frontend/scripts/actions.js
  var LABELS = {
    start: "Startet …",
    stop: "Stoppt …",
    restart: "Startet neu …",
    check: "Sucht nach Updates …",
    update: "Aktualisiert …",
    rollback: "Wechselt zurück …",
    remove: "Wird entfernt …"
  };
  function createActions(deps) {
    var state3 = getState();
    var render2 = deps.render;
    var refresh = deps.refresh;
    function act(app, action, confirmText) {
      if (confirmText && !window.confirm(confirmText)) return;
      state3.pending[app.id] = LABELS[action];
      render2();
      var url = "/api/apps/" + encodeURIComponent(app.id) + (action === "remove" ? "" : "/" + action);
      api(action === "remove" ? "DELETE" : "POST", url, {}, 18e4).then(function(r) {
        toast(r.status >= 400 ? r.data.error || "Fehler " + r.status : r.data.message || "Erledigt");
      }, function(e) {
        toast(e.message);
      }).then(function() {
        delete state3.pending[app.id];
        if (action === "remove") delete state3.openLogs[app.id];
        refresh();
      });
      setTimeout(refresh, 300);
    }
    function patch(app, changes, then) {
      api("PATCH", "/api/apps/" + encodeURIComponent(app.id), changes).then(function(r) {
        if (r.status >= 400) toast(r.data.error || "Fehler " + r.status);
        else if (then) return then();
      }, function(e) {
        toast(e.message);
      }).then(refresh);
    }
    function handleAddSubmit(e) {
      e.preventDefault();
      var repo = $("add-repo").value.trim();
      if (!repo) return;
      var btn = $("add-btn");
      btn.disabled = true;
      btn.textContent = "Lade Release …";
      api("POST", "/api/apps", { repo, channel: $("add-channel").value, autoUpdate: $("add-auto").checked }, 18e4).then(function(r) {
        if (r.status >= 400) return toast(r.data.error || "Fehler " + r.status);
        $("add-repo").value = "";
        toast(r.data.message);
      }, function(e2) {
        toast(e2.message);
      }).then(function() {
        btn.disabled = false;
        btn.textContent = "Anbinden";
        refresh();
      });
    }
    return { act, patch, handleAddSubmit };
  }

  // frontend/scripts/format.js
  function when(iso) {
    if (!iso) return "noch nie";
    var d = new Date(iso);
    var pad = function(n) {
      return (n < 10 ? "0" : "") + n;
    };
    var time = pad(d.getHours()) + ":" + pad(d.getMinutes());
    return d.toDateString() === (/* @__PURE__ */ new Date()).toDateString() ? "heute " + time : pad(d.getDate()) + "." + pad(d.getMonth() + 1) + ". " + time;
  }
  function appUrl(port, host) {
    return location.protocol + "//" + (host || location.hostname) + ":" + port + "/";
  }

  // frontend/components/app-card.js
  function renderApp(app, opts) {
    var busy = app.busy || opts.pending;
    var cur = app.current;
    var pill;
    if (busy) pill = ["busy", busy];
    else if (app.running) pill = ["on", "Läuft"];
    else if (app.wantRunning) pill = ["off", "Fehler"];
    else pill = ["", "Gestoppt"];
    var version = cur ? cur.version + (cur.prerelease ? " (Vorabversion)" : "") + (cur.commit ? " · Commit " + cur.commit : "") : "–";
    var latest;
    if (!app.latest) latest = h("span", { text: app.lastCheck ? "kein passendes Release" : "noch nicht gesucht" });
    else if (app.updateAvailable) {
      latest = h("span", { class: "new", text: app.latest.version + (app.latest.prerelease ? " (Vorabversion)" : "") + " – Update verfügbar" });
      if (app.skipVersion === app.latest.version) {
        latest.textContent += app.skipReason === "zurueck" ? " (du bist zurückgewechselt, wird nicht automatisch installiert)" : " (startete nicht, wird nicht automatisch installiert)";
      }
    } else latest = h("span", { text: app.latest.version + " – aktuell" });
    var address = null;
    if (cur) {
      var links = [h("a", { href: appUrl(cur.port), target: "_blank", rel: "noopener", text: appUrl(cur.port) })];
      var lan = opts.lan;
      if (lan.length && lan.indexOf(location.hostname) === -1) {
        links.push(h("br"), h("span", { class: "repo", text: "Im WLAN: " + lan.map(function(ip) {
          return appUrl(cur.port, ip);
        }).join(", ") }));
      }
      address = h("dd", null, links);
    }
    var channel = h("select", { disabled: !!busy, onchange: function() {
      opts.onConfigure(app, { channel: this.value }, function() {
        opts.onAction(app, "check");
      });
    } }, [
      h("option", { value: "stabil", text: "Stabil" }),
      h("option", { value: "vorab", text: "Vorabversion" })
    ]);
    channel.value = app.channel;
    var auto = h("input", { type: "checkbox", checked: app.autoUpdate, disabled: !!busy, onchange: function() {
      opts.onConfigure(app, { autoUpdate: this.checked });
    } });
    var b = function(label, action, o) {
      o = o || {};
      return h("button", { class: o.cls || null, disabled: !!busy, text: label, onclick: function() {
        opts.onAction(app, action, o.confirm);
      } });
    };
    var actions2 = [];
    if (app.running && cur) actions2.push(h("a", { class: "button primary", href: appUrl(cur.port), target: "_blank", rel: "noopener", text: "Öffnen" }));
    if (app.updateAvailable) actions2.push(b("Aktualisieren auf " + app.latest.version, "update", { cls: app.running ? null : "primary" }));
    actions2.push(b("Nach Updates suchen", "check"));
    if (app.running) {
      actions2.push(b("Neu starten", "restart"));
      actions2.push(b("Stoppen", "stop"));
    } else {
      actions2.push(b("Starten", "start", { cls: app.updateAvailable ? null : "primary" }));
    }
    if (app.previous) {
      actions2.push(b("Zurück zu " + app.previous.version, "rollback", {
        confirm: "Zurück zu Version " + app.previous.version + "? Die App startet dabei neu."
      }));
    }
    actions2.push(b("Entfernen", "remove", {
      cls: "danger",
      confirm: app.name + " entfernen? Die gespeicherten Daten der App werden dabei gelöscht."
    }));
    var log = h("details", { ontoggle: function() {
      opts.onLogToggle(app.id, this.open);
    } }, [
      h("summary", { text: "Protokoll" }),
      h("pre", { "data-log": app.id, text: "Lade …" })
    ]);
    if (opts.logOpen) log.open = true;
    return h("section", { class: "card", "data-id": app.id }, [
      h("div", { class: "app-head" }, [
        h("div", null, [
          h("h3", { text: app.name }),
          h("a", { class: "repo", href: "https://github.com/" + app.repo, target: "_blank", rel: "noopener", text: app.repo })
        ]),
        h("span", { class: "pill " + pill[0] }, [h("span", { class: "dot" }), pill[1]])
      ]),
      app.error ? h("p", { class: "error", text: app.error }) : null,
      h("dl", null, [
        h("dt", { text: "Version" }),
        h("dd", { text: version }),
        h("dt", { text: "Neueste" }),
        h("dd", null, [latest]),
        h("dt", { text: "Zuletzt gesucht" }),
        h("dd", null, [
          when(app.lastCheck),
          app.checkError ? h("span", { class: "repo", text: " – fehlgeschlagen: " + app.checkError }) : null
        ]),
        cur ? h("dt", { text: "Adresse" }) : null,
        address,
        h("dt", { text: "Kanal" }),
        h("dd", null, [channel]),
        h("dt", { text: "Auto-Update" }),
        h("dd", null, [h("label", null, [auto, "Neue Versionen selbst installieren"])])
      ]),
      h("div", { class: "actions" }, actions2),
      log
    ]);
  }

  // frontend/main.js
  var state2 = getState();
  var polling = createPolling({ render });
  var actions = createActions({ render, refresh: polling.refresh });
  function onLogToggle(id, open) {
    if (open) state2.openLogs[id] = true;
    else delete state2.openLogs[id];
    refreshLogs();
  }
  function render() {
    var box = $("apps");
    $("empty").hidden = state2.apps.length > 0;
    var ids = state2.apps.map(function(a) {
      return a.id;
    });
    Array.prototype.slice.call(box.children).forEach(function(el) {
      if (ids.indexOf(el.getAttribute("data-id")) === -1) {
        box.removeChild(el);
        delete state2.sigs[el.getAttribute("data-id")];
      }
    });
    state2.apps.forEach(function(app) {
      var sig = JSON.stringify(app) + "|" + (state2.pending[app.id] || "") + "|" + JSON.stringify(state2.panel && state2.panel.lan);
      var old = box.querySelector('[data-id="' + app.id + '"]');
      if (old && state2.sigs[app.id] === sig) return;
      var card = renderApp(app, {
        pending: state2.pending[app.id],
        lan: state2.panel && state2.panel.lan || [],
        logOpen: !!state2.openLogs[app.id],
        onAction: actions.act,
        onConfigure: actions.patch,
        onLogToggle
      });
      if (old) box.replaceChild(card, old);
      else box.appendChild(card);
      state2.sigs[app.id] = sig;
    });
  }
  $("add-form").addEventListener("submit", actions.handleAddSubmit);
  $("panel-log").addEventListener("toggle", function() {
    onLogToggle("panel", this.open);
  });
  polling.loadPanel().catch(function() {
  });
  polling.refresh();
})();
</script>
</body>
</html>
`;
    module2.exports = {
      baseDir: __dirname,
      frontendHtml: function() {
        return FRONTEND_HTML;
      }
    };
  }
});

// backend/config.js
var require_config = __commonJS({
  "backend/config.js"(exports2, module2) {
    "use strict";
    var path = require("path");
    var { baseDir } = require_start_context();
    var PANEL2 = { name: "server-panel", version: "0.1.0" };
    var PANEL_PORT2 = parseInt(process.env.PANEL_PORT || "3000", 10);
    var PANEL_BIND2 = process.env.PANEL_BIND || "127.0.0.1";
    var PANEL_HOSTS = (process.env.PANEL_HOSTS || "").split(",").map(function(h) {
      return h.trim().toLowerCase();
    }).filter(Boolean);
    var DATA_DIR2 = path.resolve(process.env.PANEL_DATA || path.join(baseDir, "panel-data"));
    var CHECK_MINUTES2 = parseInt(process.env.PANEL_CHECK_MINUTES || "30", 10);
    var GITHUB_API = (process.env.GITHUB_API || "https://api.github.com").replace(/\/+$/, "");
    var STATE_FILE = path.join(DATA_DIR2, "state.json");
    var MAX_BODY = 1024 * 1024;
    var MAX_DOWNLOAD = 20 * 1024 * 1024;
    var LOG_LINES = 300;
    module2.exports = {
      PANEL: PANEL2,
      PANEL_PORT: PANEL_PORT2,
      PANEL_BIND: PANEL_BIND2,
      PANEL_HOSTS,
      DATA_DIR: DATA_DIR2,
      STATE_FILE,
      CHECK_MINUTES: CHECK_MINUTES2,
      GITHUB_API,
      MAX_BODY,
      MAX_DOWNLOAD,
      LOG_LINES
    };
  }
});

// backend/utils/errors.js
var require_errors = __commonJS({
  "backend/utils/errors.js"(exports2, module2) {
    "use strict";
    var PanelError = class extends Error {
      constructor(status, message) {
        super(message);
        this.status = status;
      }
    };
    function errText2(e) {
      return e && e.message ? e.message : String(e);
    }
    module2.exports = { PanelError, errText: errText2 };
  }
});

// backend/utils/time.js
var require_time = __commonJS({
  "backend/utils/time.js"(exports2, module2) {
    "use strict";
    function clock(d) {
      return [d.getHours(), d.getMinutes(), d.getSeconds()].map(function(n) {
        return String(n).padStart(2, "0");
      }).join(":");
    }
    module2.exports = { clock };
  }
});

// backend/infrastructure/logging/logger.js
var require_logger = __commonJS({
  "backend/infrastructure/logging/logger.js"(exports2, module2) {
    "use strict";
    var { LOG_LINES } = require_config();
    var { clock } = require_time();
    var logs = /* @__PURE__ */ new Map();
    function addLog2(id, msg) {
      const line = "[" + clock(/* @__PURE__ */ new Date()) + "] " + msg;
      let lines = logs.get(id);
      if (!lines) logs.set(id, lines = []);
      lines.push(line);
      if (lines.length > LOG_LINES) lines.splice(0, lines.length - LOG_LINES);
      console.log((id === "panel" ? "" : "[" + id + "] ") + line);
    }
    function panelLog2(msg) {
      addLog2("panel", msg);
    }
    function getLogs(id) {
      return (logs.get(id) || []).slice();
    }
    function clearLogs(id) {
      logs.delete(id);
    }
    module2.exports = { addLog: addLog2, panelLog: panelLog2, getLogs, clearLogs };
  }
});

// backend/infrastructure/network/addresses.js
var require_addresses = __commonJS({
  "backend/infrastructure/network/addresses.js"(exports2, module2) {
    "use strict";
    var os = require("os");
    function lanAddresses2() {
      const out = [];
      const ifs = os.networkInterfaces();
      Object.keys(ifs).forEach(function(name) {
        (ifs[name] || []).forEach(function(a) {
          if ((a.family === "IPv4" || a.family === 4) && !a.internal) out.push(a.address);
        });
      });
      return out;
    }
    module2.exports = { lanAddresses: lanAddresses2 };
  }
});

// backend/infrastructure/filesystem/atomic.js
var require_atomic = __commonJS({
  "backend/infrastructure/filesystem/atomic.js"(exports2, module2) {
    "use strict";
    var fs = require("fs");
    function writeAtomic(file, text) {
      const tmp = file + ".tmp";
      const fd = fs.openSync(tmp, "w");
      try {
        fs.writeSync(fd, text);
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.renameSync(tmp, file);
    }
    module2.exports = { writeAtomic };
  }
});

// backend/infrastructure/storage/state.js
var require_state = __commonJS({
  "backend/infrastructure/storage/state.js"(exports2, module2) {
    "use strict";
    var fs = require("fs");
    var path = require("path");
    var { DATA_DIR: DATA_DIR2, STATE_FILE } = require_config();
    var { writeAtomic } = require_atomic();
    var { panelLog: panelLog2 } = require_logger();
    var { errText: errText2 } = require_errors();
    var state = { apps: [] };
    function loadState2() {
      fs.mkdirSync(DATA_DIR2, { recursive: true });
      let text;
      try {
        text = fs.readFileSync(STATE_FILE, "utf8");
      } catch (e) {
        if (e.code === "ENOENT") return;
        throw e;
      }
      try {
        state = JSON.parse(text);
        if (!Array.isArray(state.apps)) throw new Error("apps fehlt");
      } catch (e) {
        const backup = STATE_FILE + ".kaputt-" + Date.now();
        fs.renameSync(STATE_FILE, backup);
        state = { apps: [] };
        panelLog2("Einstellungen waren beschädigt (" + errText2(e) + "), gesichert als " + path.basename(backup) + ". Bitte Repos neu anbinden.");
      }
    }
    function saveState() {
      writeAtomic(STATE_FILE, JSON.stringify(state, null, 2));
    }
    function getApps2() {
      return state.apps.slice();
    }
    function findApp(id) {
      return state.apps.find(function(a) {
        return a.id === id;
      }) || null;
    }
    function registerApp(app) {
      state.apps.push(app);
    }
    function unregisterApp(id) {
      const app = findApp(id);
      state.apps = state.apps.filter(function(a) {
        return a !== app;
      });
    }
    module2.exports = {
      loadState: loadState2,
      saveState,
      getApps: getApps2,
      findApp,
      registerApp,
      unregisterApp
    };
  }
});

// backend/infrastructure/runtime/registry.js
var require_registry = __commonJS({
  "backend/infrastructure/runtime/registry.js"(exports2, module2) {
    "use strict";
    var running = /* @__PURE__ */ new Map();
    function isRunning(id) {
      return running.has(id);
    }
    function getRunning(id) {
      return running.get(id) || null;
    }
    function registerRunning(id, runtime) {
      running.set(id, runtime);
    }
    function unregisterRunning(id) {
      running.delete(id);
    }
    module2.exports = {
      isRunning,
      getRunning,
      registerRunning,
      unregisterRunning
    };
  }
});

// backend/infrastructure/runtime/module-loader.js
var require_module_loader = __commonJS({
  "backend/infrastructure/runtime/module-loader.js"(exports2, module2) {
    "use strict";
    function loadModule(file) {
      return require(file);
    }
    function forgetModule(file) {
      try {
        delete require.cache[require.resolve(file)];
      } catch (e) {
      }
    }
    module2.exports = { loadModule, forgetModule };
  }
});

// backend/infrastructure/runtime/server.js
var require_server = __commonJS({
  "backend/infrastructure/runtime/server.js"(exports2, module2) {
    "use strict";
    var http2 = require("http");
    function createServer(handler) {
      return http2.createServer(handler);
    }
    function listen(server, port) {
      return new Promise(function(resolve, reject) {
        server.once("error", reject);
        server.listen(port, "0.0.0.0", function() {
          server.removeListener("error", reject);
          resolve();
        });
      });
    }
    function closeServer(server) {
      return new Promise(function(resolve) {
        const t = setTimeout(resolve, 3e3);
        server.close(function() {
          clearTimeout(t);
          resolve();
        });
        if (typeof server.closeAllConnections === "function") server.closeAllConnections();
      });
    }
    module2.exports = { createServer, listen, closeServer };
  }
});

// backend/infrastructure/network/http-helpers.js
var require_http_helpers = __commonJS({
  "backend/infrastructure/network/http-helpers.js"(exports2, module2) {
    "use strict";
    var { MAX_BODY } = require_config();
    function readBody(req, res, done) {
      const chunks = [];
      let size = 0;
      let tooLarge = false;
      req.on("data", function(c) {
        if (tooLarge) return;
        size += c.length;
        if (size > MAX_BODY) {
          tooLarge = true;
          res.writeHead(413, { "Content-Type": "application/json; charset=utf-8", Connection: "close" });
          res.end(JSON.stringify({ error: "Anfrage größer als 1 MB" }));
        } else {
          chunks.push(c);
        }
      });
      req.on("end", function() {
        if (!tooLarge) done(Buffer.concat(chunks));
      });
    }
    function send(res, status, headers, body) {
      if (res.headersSent) return;
      if (body != null && typeof body !== "string" && !Buffer.isBuffer(body) && !(body instanceof Uint8Array)) {
        body = JSON.stringify(body);
      }
      res.writeHead(status, headers || {});
      res.end(body == null ? "" : body);
    }
    module2.exports = { readBody, send };
  }
});

// backend/utils/timeout.js
var require_timeout = __commonJS({
  "backend/utils/timeout.js"(exports2, module2) {
    "use strict";
    function withTimeout(promise, ms, what) {
      let timer;
      const timeout = new Promise(function(resolve, reject) {
        timer = setTimeout(function() {
          reject(new Error(what + " hat nach " + Math.round(ms / 1e3) + " s nicht geantwortet"));
        }, ms);
      });
      return Promise.race([promise, timeout]).finally(function() {
        clearTimeout(timer);
      });
    }
    module2.exports = { withTimeout };
  }
});

// backend/infrastructure/runtime/app-handler.js
var require_app_handler = __commonJS({
  "backend/infrastructure/runtime/app-handler.js"(exports2, module2) {
    "use strict";
    var { readBody, send } = require_http_helpers();
    var { addLog: addLog2 } = require_logger();
    var { errText: errText2 } = require_errors();
    var { withTimeout } = require_timeout();
    function appHandler(id, mod) {
      return function(req, res) {
        readBody(req, res, function(body) {
          const url = new URL(req.url, "http://localhost");
          const query = {};
          url.searchParams.forEach(function(v, k) {
            query[k] = v;
          });
          const call = Promise.resolve().then(function() {
            return mod.handle({ method: req.method, path: url.pathname, query, headers: req.headers, body });
          });
          withTimeout(call, 3e4, "handle()").then(function(out) {
            if (!out || !Number.isInteger(out.status)) throw new Error("handle() hat keine gültige Antwort geliefert");
            send(res, out.status, out.headers, out.body);
          }).catch(function(e) {
            addLog2(id, "Fehler bei " + req.method + " " + url.pathname + ": " + errText2(e));
            send(res, 500, { "Content-Type": "application/json; charset=utf-8" }, JSON.stringify({ error: "Interner Fehler" }));
          });
        });
      };
    }
    module2.exports = { appHandler };
  }
});

// backend/infrastructure/storage/paths.js
var require_paths = __commonJS({
  "backend/infrastructure/storage/paths.js"(exports2, module2) {
    "use strict";
    var path = require("path");
    var { DATA_DIR: DATA_DIR2 } = require_config();
    function appDir(id) {
      return path.join(DATA_DIR2, "apps", id);
    }
    function appDataDir(id) {
      return path.join(appDir(id), "data");
    }
    function versionsDir(id) {
      return path.join(appDir(id), "versions");
    }
    function versionRelDir(id, tag) {
      return path.join("apps", id, "versions", String(tag).replace(/[^A-Za-z0-9._-]/g, "_"));
    }
    function resolveDataPath(rel) {
      return path.join(DATA_DIR2, rel);
    }
    module2.exports = {
      appDir,
      appDataDir,
      versionsDir,
      versionRelDir,
      resolveDataPath
    };
  }
});

// shared/contracts/constants.js
var require_constants = __commonJS({
  "shared/contracts/constants.js"(exports2, module2) {
    "use strict";
    var REQUIRED_ASSETS = ["bundle.js", "bundle.js.sha256", "host.json"];
    module2.exports = { REQUIRED_ASSETS };
  }
});

// backend/modules/contracts/app-contract.js
var require_app_contract = __commonJS({
  "backend/modules/contracts/app-contract.js"(exports2, module2) {
    "use strict";
    var { PanelError } = require_errors();
    var { REQUIRED_ASSETS } = require_constants();
    function validateAppModule(mod) {
      if (!mod || typeof mod.init !== "function" || typeof mod.handle !== "function") {
        throw new PanelError(500, "bundle.js erfüllt den Vertrag nicht: init() und handle() fehlen");
      }
    }
    function getRequiredAssets() {
      return REQUIRED_ASSETS.slice();
    }
    module2.exports = { validateAppModule, getRequiredAssets };
  }
});

// backend/modules/services/lifecycle.js
var require_lifecycle = __commonJS({
  "backend/modules/services/lifecycle.js"(exports2, module2) {
    "use strict";
    var fs = require("fs");
    var path = require("path");
    var { isRunning, getRunning, registerRunning, unregisterRunning } = require_registry();
    var { loadModule, forgetModule } = require_module_loader();
    var { createServer, listen, closeServer } = require_server();
    var { appHandler } = require_app_handler();
    var { appDataDir, resolveDataPath } = require_paths();
    var { addLog: addLog2 } = require_logger();
    var { validateAppModule } = require_app_contract();
    var { PanelError, errText: errText2 } = require_errors();
    var { withTimeout } = require_timeout();
    async function callStop(app, mod) {
      if (typeof mod.stop !== "function") {
        addLog2(app.id, "Hinweis: Die App hat kein stop(). Ihre Timer laufen bis zum Neustart des Panels weiter.");
        return;
      }
      try {
        await withTimeout(Promise.resolve().then(function() {
          return mod.stop();
        }), 5e3, "stop()");
      } catch (e) {
        addLog2(app.id, "stop() fehlgeschlagen: " + errText2(e));
      }
    }
    async function startApp2(app) {
      if (isRunning(app.id)) return;
      if (!app.current) throw new PanelError(409, "Keine Version installiert");
      const inst = app.current;
      const file = path.join(resolveDataPath(inst.dir), "bundle.js");
      let mod;
      try {
        forgetModule(file);
        mod = loadModule(file);
      } catch (e) {
        forgetModule(file);
        throw new PanelError(500, "App lässt sich nicht laden: " + errText2(e));
      }
      try {
        validateAppModule(mod);
      } catch (e) {
        forgetModule(file);
        throw e;
      }
      const ctx = {
        dataDir: appDataDir(app.id),
        log: function(msg) {
          addLog2(app.id, String(msg));
        }
      };
      fs.mkdirSync(ctx.dataDir, { recursive: true });
      try {
        await withTimeout(Promise.resolve().then(function() {
          return mod.init(ctx);
        }), 2e4, "init()");
      } catch (e) {
        await callStop(app, mod);
        forgetModule(file);
        throw new PanelError(500, "Start fehlgeschlagen: " + errText2(e));
      }
      const server = createServer(appHandler(app.id, mod));
      try {
        await listen(server, inst.port);
      } catch (e) {
        await callStop(app, mod);
        forgetModule(file);
        throw new PanelError(409, e.code === "EADDRINUSE" ? "Port " + inst.port + " ist belegt. Läuft dort noch ein anderes Programm?" : "Server startet nicht: " + errText2(e));
      }
      server.on("error", function(e) {
        addLog2(app.id, "Serverfehler: " + errText2(e));
      });
      registerRunning(app.id, { mod, server, file });
      addLog2(app.id, "Läuft: Version " + inst.version + " auf Port " + inst.port);
    }
    async function stopApp(app) {
      const r = getRunning(app.id);
      if (!r) return;
      unregisterRunning(app.id);
      await closeServer(r.server);
      await callStop(app, r.mod);
      forgetModule(r.file);
      addLog2(app.id, "Gestoppt");
    }
    async function restartApp(app) {
      await stopApp(app);
      await startApp2(app);
    }
    module2.exports = {
      startApp: startApp2,
      stopApp,
      restartApp,
      isRunning
    };
  }
});

// backend/core/actions/queue.js
var require_queue = __commonJS({
  "backend/core/actions/queue.js"(exports2, module2) {
    "use strict";
    var queues = /* @__PURE__ */ new Map();
    var busy = /* @__PURE__ */ new Map();
    function exclusive(id, label, fn) {
      const prev = queues.get(id) || Promise.resolve();
      const run = prev.then(function() {
        busy.set(id, label);
        return fn();
      }).finally(function() {
        busy.delete(id);
      });
      queues.set(id, run.catch(function() {
      }));
      return run;
    }
    function getBusy(id) {
      return busy.get(id) || null;
    }
    module2.exports = { exclusive, getBusy };
  }
});

// backend/core/actions/execute.js
var require_execute = __commonJS({
  "backend/core/actions/execute.js"(exports2, module2) {
    "use strict";
    var { exclusive } = require_queue();
    var { findApp, saveState } = require_state();
    var { PanelError, errText: errText2 } = require_errors();
    function withApp2(id, label, fn, errorField) {
      const field = errorField || "error";
      return exclusive(id, label, async function() {
        const app = findApp(id);
        if (!app) throw new PanelError(404, "App nicht gefunden");
        try {
          const result = await fn(app);
          app[field] = null;
          if (findApp(id)) saveState();
          return result;
        } catch (e) {
          if (findApp(id)) {
            app[field] = errText2(e);
            saveState();
          }
          throw e;
        }
      });
    }
    module2.exports = { withApp: withApp2 };
  }
});

// backend/modules/versions/compare.js
var require_compare = __commonJS({
  "backend/modules/versions/compare.js"(exports2, module2) {
    "use strict";
    function parseVersion(v) {
      const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || ""));
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
    }
    function isNewer2(a, b) {
      const pa = parseVersion(a);
      const pb = parseVersion(b);
      if (!pa || !pb) return a !== b;
      for (let i = 0; i < 3; i++) {
        if (pa[i] !== pb[i]) return pa[i] > pb[i];
      }
      return false;
    }
    module2.exports = { isNewer: isNewer2 };
  }
});

// backend/infrastructure/network/http-client.js
var require_http_client = __commonJS({
  "backend/infrastructure/network/http-client.js"(exports2, module2) {
    "use strict";
    var http2 = require("http");
    var https = require("https");
    var { PANEL: PANEL2, MAX_DOWNLOAD } = require_config();
    function httpGet(url, headers, redirects) {
      redirects = redirects || 0;
      return new Promise(function(resolve, reject) {
        let u;
        try {
          u = new URL(url);
        } catch (e) {
          return reject(new Error("Ungültige Adresse: " + url));
        }
        const lib = u.protocol === "https:" ? https : u.protocol === "http:" ? http2 : null;
        if (!lib) return reject(new Error("Nicht unterstützte Adresse: " + url));
        const req = lib.get(u, { headers: Object.assign({ "User-Agent": "server-panel-ipad/" + PANEL2.version }, headers) }, function(res) {
          if ([301, 302, 303, 307, 308].indexOf(res.statusCode) !== -1 && res.headers.location) {
            res.resume();
            if (redirects >= 5) return reject(new Error("Zu viele Weiterleitungen"));
            return resolve(httpGet(new URL(res.headers.location, u).toString(), headers, redirects + 1));
          }
          const chunks = [];
          let size = 0;
          res.on("data", function(c) {
            size += c.length;
            if (size > MAX_DOWNLOAD) req.destroy(new Error("Datei größer als 20 MB"));
            else chunks.push(c);
          });
          res.on("end", function() {
            resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) });
          });
          res.on("error", reject);
        });
        req.setTimeout(3e4, function() {
          req.destroy(new Error("Zeitüberschreitung bei " + u.host));
        });
        req.on("error", reject);
      });
    }
    module2.exports = { httpGet };
  }
});

// backend/infrastructure/git/github-client.js
var require_github_client = __commonJS({
  "backend/infrastructure/git/github-client.js"(exports2, module2) {
    "use strict";
    var { httpGet } = require_http_client();
    var { GITHUB_API } = require_config();
    var { PanelError, errText: errText2 } = require_errors();
    var { clock } = require_time();
    async function githubApi(apiPath) {
      let r;
      try {
        r = await httpGet(GITHUB_API + apiPath, { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" });
      } catch (e) {
        throw new PanelError(502, "GitHub nicht erreichbar: " + errText2(e));
      }
      if (r.status === 200) {
        try {
          return JSON.parse(r.body.toString("utf8"));
        } catch (e) {
          throw new PanelError(502, "GitHub hat keine gültige Antwort geschickt");
        }
      }
      if (r.status === 404) throw new PanelError(404, "Repo nicht gefunden. Ist es öffentlich und richtig geschrieben?");
      if ((r.status === 403 || r.status === 429) && r.headers["x-ratelimit-remaining"] === "0") {
        const reset = parseInt(r.headers["x-ratelimit-reset"], 10);
        const when = reset ? " Wieder möglich ab " + clock(new Date(reset * 1e3)).slice(0, 5) + " Uhr." : "";
        throw new PanelError(429, "GitHub-Limit erreicht (60 Anfragen pro Stunde ohne Anmeldung)." + when);
      }
      throw new PanelError(502, "GitHub antwortet mit Status " + r.status);
    }
    async function downloadAsset(url, name) {
      let r;
      try {
        r = await httpGet(url, { Accept: "application/octet-stream" });
      } catch (e) {
        throw new PanelError(502, name + " konnte nicht geladen werden: " + errText2(e));
      }
      if (r.status !== 200) throw new PanelError(502, name + " konnte nicht geladen werden (Status " + r.status + ")");
      return r.body;
    }
    module2.exports = { githubApi, downloadAsset };
  }
});

// backend/modules/contracts/checksum.js
var require_checksum = __commonJS({
  "backend/modules/contracts/checksum.js"(exports2, module2) {
    "use strict";
    var crypto = require("crypto");
    var { PanelError } = require_errors();
    function sha256(buf) {
      return crypto.createHash("sha256").update(buf).digest("hex");
    }
    function validateChecksum(bundle, shaText) {
      const expected = (shaText.trim().split(/\s+/)[0] || "").toLowerCase();
      if (expected !== sha256(bundle)) throw new PanelError(422, "Prüfsumme von bundle.js stimmt nicht. Download beschädigt?");
    }
    module2.exports = { validateChecksum };
  }
});

// backend/modules/contracts/manifest.js
var require_manifest = __commonJS({
  "backend/modules/contracts/manifest.js"(exports2, module2) {
    "use strict";
    var { PanelError } = require_errors();
    function parseManifest(text) {
      try {
        return JSON.parse(text);
      } catch (e) {
        throw new PanelError(422, "host.json ist kein gültiges JSON");
      }
    }
    function validateManifest(host, context) {
      const port = host.port;
      if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new PanelError(422, "host.json: port fehlt oder ist ungültig");
      if (port === context.panelPort) throw new PanelError(409, "Port " + port + " benutzt das Panel selbst");
      const other = context.occupiedPorts.find(function(o) {
        return o.appId !== context.appId && o.port === port;
      });
      if (other) throw new PanelError(409, "Port " + port + " ist schon von " + other.name + " belegt");
      const minNode = Number(host.minNode || 0);
      if (minNode && context.nodeMajor < minNode) throw new PanelError(422, "Die App braucht Node " + minNode + ", hier läuft Node " + context.nodeMajor);
    }
    module2.exports = { parseManifest, validateManifest };
  }
});

// backend/infrastructure/filesystem/versions.js
var require_versions = __commonJS({
  "backend/infrastructure/filesystem/versions.js"(exports2, module2) {
    "use strict";
    var fs = require("fs");
    var path = require("path");
    function writeVersion(dir, files) {
      const tmp = dir + ".tmp";
      fs.rmSync(tmp, { recursive: true, force: true });
      try {
        fs.mkdirSync(tmp, { recursive: true });
        Object.keys(files).forEach(function(name) {
          fs.writeFileSync(path.join(tmp, name), files[name]);
        });
        fs.rmSync(dir, { recursive: true, force: true });
        fs.renameSync(tmp, dir);
      } catch (e) {
        fs.rmSync(tmp, { recursive: true, force: true });
        throw e;
      }
    }
    function removeDirectory(dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    function listDirectories(dir) {
      return fs.readdirSync(dir);
    }
    module2.exports = { writeVersion, removeDirectory, listDirectories };
  }
});

// backend/modules/versions/installer.js
var require_installer = __commonJS({
  "backend/modules/versions/installer.js"(exports2, module2) {
    "use strict";
    var { PANEL_PORT: PANEL_PORT2 } = require_config();
    var { downloadAsset } = require_github_client();
    var { validateChecksum } = require_checksum();
    var { parseManifest, validateManifest } = require_manifest();
    var { getApps: getApps2 } = require_state();
    var { versionRelDir, resolveDataPath } = require_paths();
    var { writeVersion } = require_versions();
    var { addLog: addLog2 } = require_logger();
    async function install(app, rel) {
      addLog2(app.id, "Lade Version " + rel.version + " …");
      const bundle = await downloadAsset(rel.assets["bundle.js"], "bundle.js");
      const shaText = (await downloadAsset(rel.assets["bundle.js.sha256"], "bundle.js.sha256")).toString("utf8");
      const hostText = (await downloadAsset(rel.assets["host.json"], "host.json")).toString("utf8");
      validateChecksum(bundle, shaText);
      const host = parseManifest(hostText);
      validateManifest(host, {
        appId: app.id,
        panelPort: PANEL_PORT2,
        nodeMajor: parseInt(process.versions.node, 10),
        occupiedPorts: getApps2().filter(function(a) {
          return a.current;
        }).map(function(a) {
          return { port: a.current.port, appId: a.id, name: a.current.name };
        })
      });
      const port = host.port;
      const relDir = versionRelDir(app.id, rel.tag);
      writeVersion(resolveDataPath(relDir), { "bundle.js": bundle, "host.json": hostText });
      return {
        version: rel.version,
        tag: rel.tag,
        prerelease: rel.prerelease,
        name: typeof host.name === "string" && host.name ? host.name : app.id,
        commit: host.commit || null,
        port,
        dir: relDir,
        // relativ zu DATA_DIR: der Pfad der App auf dem iPad kann sich ändern
        installedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
    }
    module2.exports = { install };
  }
});

// backend/modules/versions/switcher.js
var require_switcher = __commonJS({
  "backend/modules/versions/switcher.js"(exports2, module2) {
    "use strict";
    var path = require("path");
    var { startApp: startApp2, stopApp } = require_lifecycle();
    var { saveState } = require_state();
    var { versionsDir, resolveDataPath } = require_paths();
    var { listDirectories, removeDirectory } = require_versions();
    var { addLog: addLog2 } = require_logger();
    var { PanelError, errText: errText2 } = require_errors();
    function cleanupVersions(app) {
      const base = versionsDir(app.id);
      const keep = [app.current, app.previous].filter(Boolean).map(function(i) {
        return resolveDataPath(i.dir);
      });
      let entries = [];
      try {
        entries = listDirectories(base);
      } catch (e) {
        return;
      }
      entries.forEach(function(name) {
        const full = path.join(base, name);
        if (keep.indexOf(full) === -1) removeDirectory(full);
      });
    }
    async function switchTo(app, inst, what, fresh) {
      const old = app.current;
      const oldPrevious = app.previous;
      await stopApp(app);
      app.current = inst;
      app.previous = old || null;
      saveState();
      if (app.wantRunning) {
        try {
          await startApp2(app);
        } catch (e) {
          addLog2(app.id, what + " auf " + inst.version + " fehlgeschlagen: " + errText2(e));
          if (!old) throw e;
          app.current = old;
          app.previous = oldPrevious || null;
          if (fresh) {
            app.skipVersion = inst.version;
            app.skipReason = "startfehler";
            removeDirectory(resolveDataPath(inst.dir));
          }
          saveState();
          try {
            await startApp2(app);
            addLog2(app.id, "Version " + old.version + " läuft weiter");
          } catch (e2) {
            addLog2(app.id, "Auch Version " + old.version + " startet nicht: " + errText2(e2));
          }
          throw new PanelError(500, "Version " + inst.version + " startet nicht (" + errText2(e) + "). Version " + old.version + " läuft weiter.");
        }
      }
      cleanupVersions(app);
      addLog2(app.id, what + ": " + (old ? old.version + " → " : "") + inst.version);
    }
    module2.exports = { switchTo };
  }
});

// backend/infrastructure/git/releases.js
var require_releases = __commonJS({
  "backend/infrastructure/git/releases.js"(exports2, module2) {
    "use strict";
    var { githubApi } = require_github_client();
    var { REQUIRED_ASSETS } = require_constants();
    var { PanelError } = require_errors();
    async function latestRelease(app) {
      const list = await githubApi("/repos/" + app.repo + "/releases?per_page=30");
      if (!Array.isArray(list)) throw new PanelError(502, "Unerwartete Antwort von GitHub");
      for (const rel of list) {
        if (rel.draft) continue;
        if (rel.prerelease && app.channel !== "vorab") continue;
        const assets = {};
        (rel.assets || []).forEach(function(a) {
          if (REQUIRED_ASSETS.indexOf(a.name) !== -1) assets[a.name] = a.browser_download_url;
        });
        if (!REQUIRED_ASSETS.every(function(n) {
          return assets[n];
        })) continue;
        return {
          tag: rel.tag_name,
          version: String(rel.tag_name).replace(/^v/, ""),
          prerelease: !!rel.prerelease,
          publishedAt: rel.published_at || null,
          url: rel.html_url || null,
          assets
        };
      }
      return null;
    }
    module2.exports = { latestRelease };
  }
});

// backend/modules/versions/updater.js
var require_updater = __commonJS({
  "backend/modules/versions/updater.js"(exports2, module2) {
    "use strict";
    var { isNewer: isNewer2 } = require_compare();
    var { install } = require_installer();
    var { switchTo } = require_switcher();
    var { latestRelease } = require_releases();
    var { saveState } = require_state();
    var { REQUIRED_ASSETS } = require_constants();
    var { PanelError } = require_errors();
    function noReleaseText(app) {
      return "Kein Release " + (app.channel === "vorab" ? "" : "(ohne Vorabversionen) ") + "mit " + REQUIRED_ASSETS.join(", ") + " gefunden";
    }
    async function checkApp(app) {
      app.lastCheck = (/* @__PURE__ */ new Date()).toISOString();
      const rel = await latestRelease(app);
      app.latest = rel;
      saveState();
      return rel;
    }
    async function updateApp(app) {
      const rel = await checkApp(app);
      if (!rel) throw new PanelError(404, noReleaseText(app));
      if (app.current && !isNewer2(rel.version, app.current.version)) return "Schon aktuell (" + app.current.version + ")";
      await switchTo(app, await install(app, rel), "Update", true);
      app.skipVersion = null;
      app.skipReason = null;
      return "Aktualisiert auf " + app.current.version;
    }
    async function rollbackApp(app) {
      if (!app.previous) throw new PanelError(409, "Keine vorherige Version vorhanden");
      const from = app.current;
      await switchTo(app, app.previous, "Zurück", false);
      if (from) {
        app.skipVersion = from.version;
        app.skipReason = "zurueck";
      }
      return "Zurück auf " + app.current.version;
    }
    module2.exports = { checkApp, updateApp, rollbackApp, noReleaseText };
  }
});

// backend/modules/versions/scheduler.js
var require_scheduler = __commonJS({
  "backend/modules/versions/scheduler.js"(exports2, module2) {
    "use strict";
    var { checkApp } = require_updater();
    var { isNewer: isNewer2 } = require_compare();
    var { install } = require_installer();
    var { switchTo } = require_switcher();
    var { withApp: withApp2 } = require_execute();
    var { getApps: getApps2, saveState } = require_state();
    var { addLog: addLog2 } = require_logger();
    var { errText: errText2 } = require_errors();
    async function autoCheck2() {
      for (const app of getApps2()) {
        await withApp2(app.id, "Sucht nach Updates …", async function(a) {
          const rel = await checkApp(a);
          if (!a.autoUpdate || !rel || !a.current) return;
          if (!isNewer2(rel.version, a.current.version) || rel.version === a.skipVersion) return;
          addLog2(a.id, "Automatisches Update auf " + rel.version);
          try {
            await switchTo(a, await install(a, rel), "Automatisches Update", true);
            a.error = null;
          } catch (e) {
            a.error = "Automatisches Update: " + errText2(e);
            addLog2(a.id, a.error);
          }
          saveState();
        }, "checkError").catch(function(e) {
          addLog2(app.id, "Suche nach Updates: " + errText2(e));
        });
      }
    }
    module2.exports = { autoCheck: autoCheck2 };
  }
});

// backend/modules/repositories/identity.js
var require_identity = __commonJS({
  "backend/modules/repositories/identity.js"(exports2, module2) {
    "use strict";
    var { PanelError } = require_errors();
    function parseRepo2(input) {
      let s = String(input || "").trim();
      s = s.replace(/^https?:\/\//i, "").replace(/^(www\.)?github\.com\//i, "");
      const parts = s.split(/[/?#]/).filter(Boolean);
      if (parts.length < 2) throw new PanelError(400, "Bitte das Repo als besitzer/repo oder als GitHub-Link angeben");
      const owner = parts[0];
      const name = parts[1].replace(/\.git$/i, "");
      if (!/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(name)) {
        throw new PanelError(400, "Ungültiger Repo-Name: " + owner + "/" + name);
      }
      return owner + "/" + name;
    }
    function repoId2(repo) {
      return repo.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    }
    module2.exports = { parseRepo: parseRepo2, repoId: repoId2 };
  }
});

// backend/api/security.js
var require_security = __commonJS({
  "backend/api/security.js"(exports2, module2) {
    "use strict";
    var net = require("net");
    var { PANEL_HOSTS } = require_config();
    var { PanelError } = require_errors();
    function hostAllowed2(hostHeader) {
      if (!hostHeader) return false;
      let host = String(hostHeader).toLowerCase();
      if (host[0] === "[") host = host.slice(1, host.indexOf("]"));
      else host = host.replace(/:\d+$/, "");
      if (net.isIP(host)) return true;
      if (host === "localhost" || host.indexOf(".") === -1) return true;
      if (/\.(local|localhost|lan|home\.arpa|fritz\.box)$/.test(host)) return true;
      return PANEL_HOSTS.indexOf(host) !== -1;
    }
    function parseJsonBody(headers, body) {
      const type = String(headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      if (type !== "application/json") throw new PanelError(415, "Content-Type muss application/json sein");
      if (!body.length) return {};
      let data;
      try {
        data = JSON.parse(body.toString("utf8"));
      } catch (e) {
        throw new PanelError(400, "Ungültiges JSON");
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new PanelError(400, "JSON-Objekt erwartet");
      return data;
    }
    module2.exports = { hostAllowed: hostAllowed2, parseJsonBody };
  }
});

// backend/api/presenter.js
var require_presenter = __commonJS({
  "backend/api/presenter.js"(exports2, module2) {
    "use strict";
    var { isNewer: isNewer2 } = require_compare();
    var { isRunning } = require_lifecycle();
    var { getBusy } = require_queue();
    function view(app) {
      const inst = function(i) {
        return i ? { version: i.version, tag: i.tag, prerelease: i.prerelease, name: i.name, commit: i.commit, port: i.port, installedAt: i.installedAt } : null;
      };
      return {
        id: app.id,
        repo: app.repo,
        name: app.current ? app.current.name : app.repo.split("/")[1],
        channel: app.channel,
        autoUpdate: app.autoUpdate,
        wantRunning: app.wantRunning,
        running: isRunning(app.id),
        busy: getBusy(app.id),
        current: inst(app.current),
        previous: inst(app.previous),
        latest: app.latest ? { version: app.latest.version, tag: app.latest.tag, prerelease: app.latest.prerelease, publishedAt: app.latest.publishedAt, url: app.latest.url } : null,
        updateAvailable: !!(app.latest && app.current && isNewer2(app.latest.version, app.current.version)),
        skipVersion: app.skipVersion || null,
        skipReason: app.skipReason || null,
        lastCheck: app.lastCheck,
        error: app.error || null,
        checkError: app.checkError || null
      };
    }
    module2.exports = { view };
  }
});

// backend/modules/repositories/repository-service.js
var require_repository_service = __commonJS({
  "backend/modules/repositories/repository-service.js"(exports2, module2) {
    "use strict";
    var { parseRepo: parseRepo2, repoId: repoId2 } = require_identity();
    var { install } = require_installer();
    var { noReleaseText } = require_updater();
    var { latestRelease } = require_releases();
    var { startApp: startApp2, stopApp } = require_lifecycle();
    var { exclusive } = require_queue();
    var { withApp: withApp2 } = require_execute();
    var { findApp, registerApp, unregisterApp, saveState } = require_state();
    var { appDir } = require_paths();
    var { removeDirectory } = require_versions();
    var { addLog: addLog2, panelLog: panelLog2, clearLogs } = require_logger();
    var { PanelError, errText: errText2 } = require_errors();
    function addApp(input) {
      const repo = parseRepo2(input.repo);
      const id = repoId2(repo);
      if (findApp(id)) return Promise.reject(new PanelError(409, repo + " ist schon angebunden"));
      return exclusive(id, "Wird angebunden …", async function() {
        if (findApp(id)) throw new PanelError(409, repo + " ist schon angebunden");
        const app = {
          id,
          repo,
          channel: input.channel === "vorab" ? "vorab" : "stabil",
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
          addedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        const rel = await latestRelease(app);
        if (!rel) throw new PanelError(404, noReleaseText(app));
        app.current = await install(app, rel);
        app.latest = rel;
        app.lastCheck = (/* @__PURE__ */ new Date()).toISOString();
        registerApp(app);
        saveState();
        addLog2(id, "Angebunden: " + repo + " (Kanal " + (app.channel === "vorab" ? "Vorabversion" : "Stabil") + ")");
        try {
          await startApp2(app);
          return { app, message: app.current.name + " " + app.current.version + " läuft auf Port " + app.current.port };
        } catch (e) {
          app.wantRunning = false;
          app.error = errText2(e);
          saveState();
          addLog2(id, errText2(e));
          return { app, message: "Installiert, aber nicht gestartet: " + errText2(e) };
        }
      });
    }
    function configureApp(id, changes) {
      const app = findApp(id);
      if (!app) throw new PanelError(404, "App nicht gefunden");
      if (changes.channel !== void 0) {
        if (changes.channel !== "stabil" && changes.channel !== "vorab") throw new PanelError(400, "Kanal muss stabil oder vorab sein");
        if (changes.channel !== app.channel) {
          app.channel = changes.channel;
          app.latest = null;
          app.skipVersion = null;
          app.skipReason = null;
          addLog2(id, "Kanal: " + (app.channel === "vorab" ? "Vorabversion" : "Stabil"));
        }
      }
      if (changes.autoUpdate !== void 0) {
        app.autoUpdate = changes.autoUpdate === true;
        addLog2(id, "Automatisch aktualisieren: " + (app.autoUpdate ? "an" : "aus"));
      }
      saveState();
      return app;
    }
    function removeApp(id) {
      return withApp2(id, "Wird entfernt …", async function(app) {
        await stopApp(app);
        unregisterApp(app.id);
        saveState();
        removeDirectory(appDir(id));
        clearLogs(id);
        panelLog2("Entfernt: " + app.repo);
      });
    }
    module2.exports = { addApp, configureApp, removeApp };
  }
});

// backend/api/router.js
var require_router = __commonJS({
  "backend/api/router.js"(exports2, module2) {
    "use strict";
    var { PANEL: PANEL2, PANEL_PORT: PANEL_PORT2, PANEL_BIND: PANEL_BIND2, CHECK_MINUTES: CHECK_MINUTES2 } = require_config();
    var { parseJsonBody } = require_security();
    var { view } = require_presenter();
    var { addApp, configureApp, removeApp } = require_repository_service();
    var { checkApp, updateApp, rollbackApp, noReleaseText } = require_updater();
    var { isNewer: isNewer2 } = require_compare();
    var { startApp: startApp2, stopApp, restartApp } = require_lifecycle();
    var { withApp: withApp2 } = require_execute();
    var { getApps: getApps2, findApp } = require_state();
    var { getLogs } = require_logger();
    var { lanAddresses: lanAddresses2 } = require_addresses();
    var { PanelError } = require_errors();
    function json(status, obj) {
      return {
        status,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
        body: JSON.stringify(obj)
      };
    }
    function createPanelRouter2(frontendHtml2) {
      return async function panelRoute(method, p, headers, rawBody) {
        if (method === "GET" && (p === "/" || p === "/index.html")) {
          return { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }, body: frontendHtml2 };
        }
        if (method === "GET" && p === "/api/panel") {
          return json(200, {
            name: PANEL2.name,
            version: PANEL2.version,
            node: process.version,
            port: PANEL_PORT2,
            nurDiesesGeraet: PANEL_BIND2 === "127.0.0.1" || PANEL_BIND2 === "localhost",
            lan: lanAddresses2(),
            pruefMinuten: CHECK_MINUTES2
          });
        }
        if (method === "GET" && p === "/api/apps") return json(200, { apps: getApps2().map(view) });
        if (method === "GET" && p === "/api/log") return json(200, { lines: getLogs("panel") });
        const body = method === "GET" ? {} : parseJsonBody(headers, rawBody);
        if (p === "/api/apps") {
          if (method !== "POST") throw new PanelError(405, "Methode nicht erlaubt");
          const out = await addApp(body);
          return json(201, { app: view(out.app), message: out.message });
        }
        const m = /^\/api\/apps\/([a-z0-9-]+)(?:\/([a-z]+))?$/.exec(p);
        if (!m) throw new PanelError(404, "Nicht gefunden: " + p);
        const id = m[1];
        const action = m[2] || "";
        if (!findApp(id)) throw new PanelError(404, "App nicht gefunden");
        if (method === "GET" && action === "log") return json(200, { lines: getLogs(id) });
        if (!action) {
          if (method === "PATCH") {
            const app = configureApp(id, body);
            return json(200, { app: view(app), message: "Gespeichert" });
          }
          if (method === "DELETE") {
            await removeApp(id);
            return json(200, { message: "Entfernt" });
          }
          throw new PanelError(405, "Methode nicht erlaubt");
        }
        if (method !== "POST") throw new PanelError(405, "Methode nicht erlaubt");
        let message;
        switch (action) {
          case "start":
            message = await withApp2(id, "Startet …", async function(app) {
              app.wantRunning = true;
              await startApp2(app);
              return "Gestartet";
            });
            break;
          case "stop":
            message = await withApp2(id, "Stoppt …", async function(app) {
              app.wantRunning = false;
              await stopApp(app);
              return "Gestoppt";
            });
            break;
          case "restart":
            message = await withApp2(id, "Startet neu …", async function(app) {
              app.wantRunning = true;
              await restartApp(app);
              return "Neu gestartet";
            });
            break;
          case "check":
            message = await withApp2(id, "Sucht nach Updates …", async function(app) {
              const rel = await checkApp(app);
              if (!rel) return noReleaseText(app);
              if (app.current && isNewer2(rel.version, app.current.version)) return "Update verfügbar: " + rel.version;
              return "Aktuell (" + rel.version + ")";
            }, "checkError");
            break;
          case "update":
            message = await withApp2(id, "Aktualisiert …", updateApp);
            break;
          case "rollback":
            message = await withApp2(id, "Wechselt zurück …", rollbackApp);
            break;
          default:
            throw new PanelError(404, "Unbekannte Aktion: " + action);
        }
        return json(200, { app: view(findApp(id)), message });
      };
    }
    module2.exports = { createPanelRouter: createPanelRouter2, json };
  }
});

// backend/api/handler.js
var require_handler = __commonJS({
  "backend/api/handler.js"(exports2, module2) {
    "use strict";
    var { json } = require_router();
    var { hostAllowed: hostAllowed2 } = require_security();
    var { readBody, send } = require_http_helpers();
    var { panelLog: panelLog2 } = require_logger();
    var { PanelError, errText: errText2 } = require_errors();
    function createPanelHandler2(router) {
      return function panelHandler(req, res) {
        if (!hostAllowed2(req.headers.host)) {
          return send(res, 403, { "Content-Type": "text/plain; charset=utf-8" }, "Zugriff über diesen Hostnamen ist nicht erlaubt.");
        }
        readBody(req, res, function(body) {
          const url = new URL(req.url, "http://localhost");
          router(req.method, url.pathname, req.headers, body).then(function(out) {
            send(res, out.status, out.headers, out.body);
          }, function(e) {
            if (!(e instanceof PanelError)) panelLog2("Fehler: " + (e && e.stack || e));
            const out = json(e instanceof PanelError ? e.status : 500, { error: errText2(e) });
            send(res, out.status, out.headers, out.body);
          });
        });
      };
    }
    module2.exports = { createPanelHandler: createPanelHandler2 };
  }
});

// backend/main.js
var http = require("http");
var {
  PANEL,
  PANEL_PORT,
  PANEL_BIND,
  DATA_DIR,
  CHECK_MINUTES
} = require_config();
var { errText } = require_errors();
var { addLog, panelLog } = require_logger();
var { lanAddresses } = require_addresses();
var { loadState, getApps } = require_state();
var { startApp } = require_lifecycle();
var { withApp } = require_execute();
var { isNewer } = require_compare();
var { autoCheck } = require_scheduler();
var { parseRepo, repoId } = require_identity();
var { hostAllowed } = require_security();
var { createPanelRouter } = require_router();
var { createPanelHandler } = require_handler();
var { frontendHtml } = require_start_context();
global.__IPAD_HOST__ = true;
function main() {
  loadState();
  process.on("uncaughtException", function(e) {
    panelLog("Unbehandelter Fehler, Panel läuft weiter: " + (e && e.stack || e));
  });
  process.on("unhandledRejection", function(e) {
    panelLog("Unbehandelter Fehler, Panel läuft weiter: " + (e && e.stack || e));
  });
  const server = http.createServer(createPanelHandler(createPanelRouter(frontendHtml())));
  server.on("error", function(e) {
    panelLog(e.code === "EADDRINUSE" ? "Port " + PANEL_PORT + " ist belegt. Läuft das Panel schon?" : "Serverfehler: " + errText(e));
    if (e.code === "EADDRINUSE") process.exit(1);
  });
  server.listen(PANEL_PORT, PANEL_BIND, function() {
    panelLog(PANEL.name + " " + PANEL.version + " läuft, Daten in " + DATA_DIR);
    panelLog("Öffnen: http://localhost:" + PANEL_PORT + "/");
    if (PANEL_BIND !== "127.0.0.1" && PANEL_BIND !== "localhost") {
      lanAddresses().forEach(function(ip) {
        panelLog("Im WLAN: http://" + ip + ":" + PANEL_PORT + "/");
      });
    }
  });
  const starts = getApps().filter(function(a) {
    return a.wantRunning;
  }).map(function(a) {
    return withApp(a.id, "Startet …", startApp).catch(function(e) {
      addLog(a.id, "Start fehlgeschlagen: " + errText(e));
    });
  });
  Promise.all(starts).then(function() {
    if (CHECK_MINUTES > 0) {
      autoCheck();
      setInterval(autoCheck, CHECK_MINUTES * 60 * 1e3);
    }
  });
}
if (!global.__PANEL_NO_START__) main();
module.exports = { parseRepo, repoId, isNewer, hostAllowed };
