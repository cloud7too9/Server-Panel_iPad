'use strict';
/*
 * Lädt bundle.js einer App mit dem nativen require von Node. Im gebündelten Panel
 * (dist/panel.js) bleibt das der echte require: Die App-Dateien liegen außerhalb des Bundles.
 */

function loadModule(file) {
  return require(file);
}

// Node legt Module unter ihrem echten Pfad ab (Symlinks aufgelöst), daher über require.resolve
function forgetModule(file) {
  try {
    delete require.cache[require.resolve(file)];
  } catch (e) {
    // Datei gibt es nicht mehr: nichts zu vergessen
  }
}

module.exports = { loadModule: loadModule, forgetModule: forgetModule };
