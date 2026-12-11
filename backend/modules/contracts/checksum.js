'use strict';

const crypto = require('crypto');
const { PanelError } = require('../../utils/errors');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

// shaText ist der Inhalt von bundle.js.sha256 (Ausgabe von sha256sum): erstes Wort zählt
function validateChecksum(bundle, shaText) {
  const expected = (shaText.trim().split(/\s+/)[0] || '').toLowerCase();
  if (expected !== sha256(bundle)) throw new PanelError(422, 'Prüfsumme von bundle.js stimmt nicht. Download beschädigt?');
}

module.exports = { validateChecksum: validateChecksum };
