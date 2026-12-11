'use strict';
/*
 * Darstellung einer App für die API (AppView). Gibt keine Installationspfade,
 * Download-Adressen oder Modulobjekte heraus.
 */

const { isNewer } = require('../modules/versions/compare');
const { isRunning } = require('../modules/services/lifecycle');
const { getBusy } = require('../core/actions/queue');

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
    running: isRunning(app.id),
    busy: getBusy(app.id),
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

module.exports = { view: view };
