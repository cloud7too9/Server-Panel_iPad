'use strict';
/*
 * Setzt die Oberfläche aus frontend/ zu einer HTML-Seite zusammen: CSS und das gebündelte
 * Browser-JavaScript stehen inline darin, wie bisher in einer Datei.
 *
 * Genutzt beim Start aus den Quellen (backend/start-context.js) und beim Build
 * (scripts/build.js). Braucht esbuild (Entwicklungsabhängigkeit).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FRONTEND = path.join(ROOT, 'frontend');

const CSS_TAG = '<link rel="stylesheet" href="styles/main.css">';
const JS_TAG = '<script type="module" src="main.js"></script>';

// Ersetzt genau ein Vorkommen; split/join statt replace, damit $-Folgen im Code nicht stören
function replaceOnce(text, tag, replacement) {
  const parts = text.split(tag);
  if (parts.length !== 2) throw new Error('frontend/index.html: ' + tag + ' muss genau einmal vorkommen');
  return parts.join(replacement);
}

// Browser-JavaScript aus frontend/main.js und seinen Importen als ein Skript (IIFE)
function bundleScript() {
  const esbuild = require('esbuild');
  const out = esbuild.buildSync({
    entryPoints: [path.join(FRONTEND, 'main.js')],
    absWorkingDir: ROOT,          // Pfade in den Kommentaren relativ: gleiche Ausgabe auf jedem Rechner
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2017',
    charset: 'utf8',
    legalComments: 'none',
    write: false,
    logLevel: 'warning'
  });
  return out.outputFiles[0].text;
}

function buildFrontendHtml() {
  const html = fs.readFileSync(path.join(FRONTEND, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(FRONTEND, 'styles', 'main.css'), 'utf8');
  const js = bundleScript();

  // Inline-Inhalte dürfen ihr Element nicht vorzeitig beenden
  if (/<\/style/i.test(css)) throw new Error('main.css enthält </style');
  if (/<\/script|<!--/i.test(js)) throw new Error('Browser-Skript enthält </script oder <!--');

  // CSS eingerückt wie die übrigen Zeilen im <style>-Block
  const indented = css.split('\n').map(function (line) { return line ? '  ' + line : line; }).join('\n');
  let page = replaceOnce(html, CSS_TAG, '<style>\n' + indented + '</style>');
  page = replaceOnce(page, JS_TAG, '<script>\n' + js + '</script>');
  return page;
}

module.exports = { buildFrontendHtml: buildFrontendHtml };
