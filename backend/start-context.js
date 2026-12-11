'use strict';
/*
 * Startkontext der Quellen:
 *   baseDir        Projektordner; dort liegt wie bisher panel-data/
 *   frontendHtml() HTML der Oberfläche, beim Aufruf aus frontend/ zusammengesetzt (braucht esbuild)
 *
 * scripts/build.js ersetzt diese Datei im Bundle: Dort ist der Ordner von dist/panel.js
 * die Basis (der Ordner, in dem die Datei auf dem iPad liegt), und das HTML ist eingebettet.
 */

const path = require('path');

module.exports = {
  baseDir: path.join(__dirname, '..'),
  frontendHtml: function () {
    return require('../scripts/frontend').buildFrontendHtml();
  }
};
