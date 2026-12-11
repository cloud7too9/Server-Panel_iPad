import { api } from './api.js';
import { getState } from './state.js';
import { $ } from './dom.js';
import { setConnected } from '../components/connection.js';
import { toast } from '../components/toast.js';
import { refreshLogs } from '../components/logs.js';

// Datenaktualisierung: alle 4 s, während einer Aktion jede Sekunde. render kommt vom Controller.
export function createPolling(deps) {
  var state = getState();
  var render = deps.render;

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

  return { loadPanel: loadPanel, refresh: refresh };
}
