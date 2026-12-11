import { api } from './api.js';
import { getState } from './state.js';
import { $ } from './dom.js';
import { toast } from '../components/toast.js';

var LABELS = {
  start: 'Startet …', stop: 'Stoppt …', restart: 'Startet neu …', check: 'Sucht nach Updates …',
  update: 'Aktualisiert …', rollback: 'Wechselt zurück …', remove: 'Wird entfernt …'
};

// Benutzeraktionen. render und refresh kommen vom Controller.
export function createActions(deps) {
  var state = getState();
  var render = deps.render;
  var refresh = deps.refresh;

  // Aktion einer App (start, stop, restart, check, update, rollback, remove)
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

  // Einstellungen einer App ändern; then läuft nur bei Erfolg
  function patch(app, changes, then) {
    api('PATCH', '/api/apps/' + encodeURIComponent(app.id), changes).then(function (r) {
      if (r.status >= 400) toast(r.data.error || 'Fehler ' + r.status);
      else if (then) return then();
    }, function (e) { toast(e.message); }).then(refresh);
  }

  // Formular "Repo anbinden"
  function handleAddSubmit(e) {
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
  }

  return { act: act, patch: patch, handleAddSubmit: handleAddSubmit };
}
