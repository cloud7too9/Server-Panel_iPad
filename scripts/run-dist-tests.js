'use strict';
/*
 * Testet die ausgelieferte Datei für sich allein:  npm run test:dist  (baut vorher)
 *
 * Kopiert dist/panel.js als einzige Datei in einen leeren temporären Ordner, ohne Quellen
 * und ohne node_modules daneben, und führt dort die Verhaltenstests aus (PANEL_ENTRY).
 * Braucht das Bundle noch eine Quelldatei oder ein Paket, schlagen die Tests fehl.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const BUNDLE = path.join(ROOT, 'dist', 'panel.js');
const TESTS = ['test/panel.test.js', 'test/exports.test.js'];

if (!fs.existsSync(BUNDLE)) {
  console.error('dist/panel.js fehlt. Zuerst: npm run build');
  process.exit(1);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-dist-'));
const entry = path.join(dir, 'panel.js');
fs.copyFileSync(BUNDLE, entry);
console.log('Teste ' + entry + ' (Kopie von dist/panel.js, allein im Ordner)');

const result = spawnSync(process.execPath, ['--test'].concat(TESTS), {
  cwd: ROOT,
  env: Object.assign({}, process.env, { PANEL_ENTRY: entry }),
  stdio: 'inherit'
});

fs.rmSync(dir, { recursive: true, force: true });
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status === null ? 1 : result.status);
