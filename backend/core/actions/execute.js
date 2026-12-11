'use strict';

const { exclusive } = require('./queue');
const { findApp, saveState } = require('../../infrastructure/storage/state');
const { PanelError, errText } = require('../../utils/errors');

// Führt fn mit der App aus und merkt sich einen Fehler für die Anzeige:
// in app.error (Starten, Update …) oder in app.checkError (Suche nach Updates)
function withApp(id, label, fn, errorField) {
  const field = errorField || 'error';
  return exclusive(id, label, async function () {
    const app = findApp(id);
    if (!app) throw new PanelError(404, 'App nicht gefunden');
    try {
      const result = await fn(app);
      app[field] = null;
      if (findApp(id)) saveState();
      return result;
    } catch (e) {
      if (findApp(id)) {
        app[field] = errText(e);
        saveState();
      }
      throw e;
    }
  });
}

module.exports = { withApp: withApp };
