'use strict';
/*
 * Erzeugt dist/panel.js: das ganze Panel in einer Datei für Node.js Lab (Node 18, CommonJS).
 *
 *   npm run build
 *
 * - Backend ab backend/main.js mit esbuild gebündelt (platform node, format cjs, target node18).
 *   Nur eingebaute Node-Module, keine Pakete. Der require für bundle.js der Apps bleibt der
 *   native require der Datei (Variablenpfad, wird nicht gebündelt), ebenso require.resolve
 *   und require.cache.
 * - backend/start-context.js wird ersetzt: Basisordner ist der Ordner von panel.js
 *   (dort entsteht wie bisher panel-data/), das HTML der Oberfläche steht fest in der Datei.
 *
 * Gleiche Quellen ergeben die gleiche Datei (Pfade relativ zum Projektordner, keine Zeitstempel).
 */

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const { buildFrontendHtml } = require('./frontend');

const ROOT = path.join(__dirname, '..');
const ENTRY = path.join(ROOT, 'backend', 'main.js');
const START_CONTEXT = path.join(ROOT, 'backend', 'start-context.js');
const OUTFILE = path.join(ROOT, 'dist', 'panel.js');

const BANNER = [
  '// Server-Panel für das iPad – eine Datei, keine Abhängigkeiten, Node 18 (Node.js Lab).',
  '// Start: node panel.js  →  http://localhost:3000/   Daten: panel-data/ neben dieser Datei.',
  '// Erzeugt mit `npm run build` aus backend/ und frontend/ – nicht von Hand bearbeiten.'
].join('\n');

// Startkontext der Auslieferung: ersetzt backend/start-context.js
function startContextSource(html) {
  return [
    "'use strict';",
    'const FRONTEND_HTML = ' + JSON.stringify(html) + ';',
    'module.exports = {',
    '  baseDir: __dirname,',
    '  frontendHtml: function () { return FRONTEND_HTML; }',
    '};',
    ''
  ].join('\n');
}

function build() {
  const html = buildFrontendHtml();

  const replaceStartContext = {
    name: 'start-context',
    setup: function (b) {
      b.onLoad({ filter: /[\\/]backend[\\/]start-context\.js$/ }, function (args) {
        if (path.resolve(args.path) !== START_CONTEXT) return undefined;
        return { contents: startContextSource(html), loader: 'js', resolveDir: path.dirname(START_CONTEXT) };
      });
    }
  };

  // esbuild.build statt buildSync: Plugins gibt es nur in der asynchronen Fassung
  return esbuild.build({
    entryPoints: [ENTRY],
    absWorkingDir: ROOT,          // Pfade in den Kommentaren relativ: gleiche Ausgabe auf jedem Rechner
    outfile: OUTFILE,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    charset: 'utf8',
    legalComments: 'none',
    banner: { js: BANNER },
    plugins: [replaceStartContext],
    metafile: true,
    logLevel: 'warning'
  }).then(function (res) {
    // Sicherheitsnetz: nur eigene Quellen, kein Paket und kein Build-Werkzeug im Bundle
    const inputs = Object.keys(res.metafile.inputs);
    const foreign = inputs.filter(function (p) { return !/^(backend|shared)\//.test(p); });
    if (foreign.length) throw new Error('Unerwartete Dateien im Bundle: ' + foreign.join(', '));
    if (inputs.indexOf('backend/start-context.js') === -1) throw new Error('Startkontext fehlt im Bundle');
    const size = fs.statSync(OUTFILE).size;
    console.log('dist/panel.js geschrieben (' + Math.round(size / 1024) + ' KB, ' + inputs.length + ' Quelldateien)');
  });
}

build().catch(function (e) {
  console.error(e && e.message || e);
  process.exit(1);
});
