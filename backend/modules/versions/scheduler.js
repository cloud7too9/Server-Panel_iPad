'use strict';
/*
 * Automatische Suche nach Updates für alle Apps. Den Zeitgeber setzt main.js.
 */

const { checkApp } = require('./updater');
const { isNewer } = require('./compare');
const { install } = require('./installer');
const { switchTo } = require('./switcher');
const { withApp } = require('../../core/actions/execute');
const { getApps, saveState } = require('../../infrastructure/storage/state');
const { addLog } = require('../../infrastructure/logging/logger');
const { errText } = require('../../utils/errors');

// Nacheinander für jede App, jeweils in ihrer Warteschlange
async function autoCheck() {
  for (const app of getApps()) {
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

module.exports = { autoCheck: autoCheck };
