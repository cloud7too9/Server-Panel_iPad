'use strict';

// Fehler mit HTTP-Status für die Antwort der Panel-API
class PanelError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function errText(e) {
  return e && e.message ? e.message : String(e);
}

module.exports = { PanelError: PanelError, errText: errText };
