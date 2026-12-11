import { h } from '../scripts/dom.js';
import { when, appUrl } from '../scripts/format.js';

// Karte einer App. Kennt weder Aktionen noch Abfrage: Alles kommt über opts.
//   pending      Text einer gerade gestarteten Aktion oder undefined
//   lan          WLAN-Adressen des Panels
//   logOpen      Protokoll aufgeklappt
//   onAction(app, action, confirmText?)
//   onConfigure(app, changes, after?)
//   onLogToggle(id, open)
export function renderApp(app, opts) {
  var busy = app.busy || opts.pending;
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
    var lan = opts.lan;
    if (lan.length && lan.indexOf(location.hostname) === -1) {
      links.push(h('br'), h('span', { class: 'repo', text: 'Im WLAN: ' + lan.map(function (ip) { return appUrl(cur.port, ip); }).join(', ') }));
    }
    address = h('dd', null, links);
  }

  var channel = h('select', { disabled: !!busy, onchange: function () {
    opts.onConfigure(app, { channel: this.value }, function () { opts.onAction(app, 'check'); });
  } }, [
    h('option', { value: 'stabil', text: 'Stabil' }),
    h('option', { value: 'vorab', text: 'Vorabversion' })
  ]);
  channel.value = app.channel;

  var auto = h('input', { type: 'checkbox', checked: app.autoUpdate, disabled: !!busy, onchange: function () {
    opts.onConfigure(app, { autoUpdate: this.checked });
  } });

  var b = function (label, action, o) {
    o = o || {};
    return h('button', { class: o.cls || null, disabled: !!busy, text: label, onclick: function () { opts.onAction(app, action, o.confirm); } });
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
    opts.onLogToggle(app.id, this.open);
  } }, [
    h('summary', { text: 'Protokoll' }),
    h('pre', { 'data-log': app.id, text: 'Lade …' })
  ]);
  if (opts.logOpen) log.open = true;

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
