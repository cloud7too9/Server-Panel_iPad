// Controller der Oberfläche: verbindet Abfrage, Aktionen und Darstellung über Callbacks,
// damit sich die Module nicht gegenseitig importieren.

import { getState } from './scripts/state.js';
import { $ } from './scripts/dom.js';
import { createPolling } from './scripts/polling.js';
import { createActions } from './scripts/actions.js';
import { renderApp } from './components/app-card.js';
import { refreshLogs } from './components/logs.js';

var state = getState();
var polling = createPolling({ render: render });
var actions = createActions({ render: render, refresh: polling.refresh });

function onLogToggle(id, open) {
  if (open) state.openLogs[id] = true; else delete state.openLogs[id];
  refreshLogs();
}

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
    var card = renderApp(app, {
      pending: state.pending[app.id],
      lan: (state.panel && state.panel.lan) || [],
      logOpen: !!state.openLogs[app.id],
      onAction: actions.act,
      onConfigure: actions.patch,
      onLogToggle: onLogToggle
    });
    if (old) box.replaceChild(card, old); else box.appendChild(card);
    state.sigs[app.id] = sig;
  });
}

$('add-form').addEventListener('submit', actions.handleAddSubmit);

$('panel-log').addEventListener('toggle', function () {
  onLogToggle('panel', this.open);
});

polling.loadPanel().catch(function () {});
polling.refresh();
