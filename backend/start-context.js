'use strict';
/*
 * Startkontext der Quellen: von hier aus gestartet, gilt der Projektordner als Basis
 * (dort liegt wie bisher panel-data/).
 *
 * scripts/build.js ersetzt diese Datei im Bundle: Dort ist der Ordner von dist/panel.js
 * die Basis, also der Ordner, in dem die Datei auf dem iPad liegt.
 */

const path = require('path');

module.exports = {
  baseDir: path.join(__dirname, '..')
};
