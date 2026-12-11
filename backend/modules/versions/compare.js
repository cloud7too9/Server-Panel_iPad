'use strict';
/*
 * Versionsvergleich: nur die ersten drei Zifferngruppen zählen (keine vollständige SemVer-Logik).
 */

// "v1.2.3" oder "1.2.3" → [1, 2, 3]
function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v || ''));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

// Ist a neuer als b?
function isNewer(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return a !== b;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i];
  }
  return false;
}

module.exports = { isNewer: isNewer };
