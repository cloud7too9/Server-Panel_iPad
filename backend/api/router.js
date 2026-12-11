'use strict';
/*
 * Routen der Panel-API. Kein eigener Zustand. Das HTML der Oberfläche kommt fertig von
 * außen (AE-09): Der Router weiß nicht, ob es aus den Quellen oder dem Bundle stammt.
 */

const { PANEL, PANEL_PORT, PANEL_BIND, CHECK_MINUTES } = require('../config');
const { parseJsonBody } = require('./security');
const { view } = require('./presenter');
const { addApp, configureApp, removeApp } = require('../modules/repositories/repository-service');
const { checkApp, updateApp, rollbackApp, noReleaseText } = require('../modules/versions/updater');
const { isNewer } = require('../modules/versions/compare');
const { startApp, stopApp, restartApp } = require('../modules/services/lifecycle');
const { withApp } = require('../core/actions/execute');
const { getApps, findApp } = require('../infrastructure/storage/state');
const { getLogs } = require('../infrastructure/logging/logger');
const { lanAddresses } = require('../infrastructure/network/addresses');
const { PanelError } = require('../utils/errors');

function json(status, obj) {
  return {
    status: status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify(obj)
  };
}

// Liefert panelRoute(method, path, headers, rawBody) → Promise<{ status, headers, body }>
function createPanelRouter(frontendHtml) {
  return async function panelRoute(method, p, headers, rawBody) {
    if (method === 'GET' && (p === '/' || p === '/index.html')) {
      return { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }, body: frontendHtml };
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
    if (method === 'GET' && p === '/api/apps') return json(200, { apps: getApps().map(view) });
    if (method === 'GET' && p === '/api/log') return json(200, { lines: getLogs('panel') });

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

    if (method === 'GET' && action === 'log') return json(200, { lines: getLogs(id) });

    if (!action) {
      if (method === 'PATCH') {
        const app = configureApp(id, body);
        return json(200, { app: view(app), message: 'Gespeichert' });
      }
      if (method === 'DELETE') {
        await removeApp(id);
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
          await restartApp(app);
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
  };
}

module.exports = { createPanelRouter: createPanelRouter, json: json };
