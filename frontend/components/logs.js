import { api } from '../scripts/api.js';
import { getState } from '../scripts/state.js';
import { $ } from '../scripts/dom.js';

// Lädt die offenen Protokolle neu; bleibt unten, wenn man schon unten war
export function refreshLogs() {
  var state = getState();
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
