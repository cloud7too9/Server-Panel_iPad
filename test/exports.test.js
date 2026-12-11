'use strict';
/*
 * Tests für die vier Hilfsfunktionen, die der Einstieg exportiert:
 * parseRepo, repoId, isNewer, hostAllowed.
 *
 * Lädt den Einstieg mit global.__PANEL_NO_START__: Dabei darf kein Server starten
 * und nichts im Datenordner entstehen. PANEL_ENTRY wählt den Einstieg
 * (Quellen oder die gebündelte Datei), siehe panel.test.js.
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ENTRY = process.env.PANEL_ENTRY
  ? path.resolve(process.env.PANEL_ENTRY)
  : path.join(__dirname, '..', 'backend', 'main.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-export-'));
const dataDir = path.join(tmp, 'daten');
process.env.PANEL_DATA = dataDir;
test.after(function () { fs.rmSync(tmp, { recursive: true, force: true }); });
process.env.PANEL_HOSTS = ' Mein-iPad.example , ';
global.__PANEL_NO_START__ = true;
const panel = require(ENTRY);

function rejects400(input, message) {
  assert.throws(function () { panel.parseRepo(input); }, function (e) {
    assert.strictEqual(e.status, 400);
    assert.strictEqual(e.message, message);
    return true;
  });
}

test('Laden ohne Start', function () {
  assert.deepStrictEqual(Object.keys(panel).sort(), ['hostAllowed', 'isNewer', 'parseRepo', 'repoId']);
  assert.strictEqual(global.__IPAD_HOST__, true, 'Host-Flag ist nach dem Laden gesetzt');
  assert.ok(!fs.existsSync(dataDir), 'kein Datenordner ohne Start');
});

test('parseRepo', function () {
  assert.strictEqual(panel.parseRepo('owner/repo'), 'owner/repo');
  assert.strictEqual(panel.parseRepo('  owner/repo  '), 'owner/repo');
  assert.strictEqual(panel.parseRepo('https://github.com/Owner/Repo.git'), 'Owner/Repo');
  assert.strictEqual(panel.parseRepo('HTTP://www.GitHub.com/owner/repo/tree/main'), 'owner/repo');
  assert.strictEqual(panel.parseRepo('github.com/owner/my.repo_1'), 'owner/my.repo_1');
  assert.strictEqual(panel.parseRepo('owner/repo?tab=readme#top'), 'owner/repo');
  assert.strictEqual(panel.parseRepo('cloud7too9/Server-Panel_iPad'), 'cloud7too9/Server-Panel_iPad');

  rejects400('quatsch', 'Bitte das Repo als besitzer/repo oder als GitHub-Link angeben');
  rejects400('', 'Bitte das Repo als besitzer/repo oder als GitHub-Link angeben');
  rejects400(undefined, 'Bitte das Repo als besitzer/repo oder als GitHub-Link angeben');
  rejects400('https://github.com/owner', 'Bitte das Repo als besitzer/repo oder als GitHub-Link angeben');
  rejects400('own_er/repo', 'Ungültiger Repo-Name: own_er/repo');
  rejects400('owner/re po', 'Ungültiger Repo-Name: owner/re po');
});

test('repoId', function () {
  assert.strictEqual(panel.repoId('cloud7too9/Server-Panel_iPad'), 'cloud7too9-server-panel-ipad');
  assert.strictEqual(panel.repoId('Owner/My.Repo'), 'owner-my-repo');
  assert.strictEqual(panel.repoId('-owner/repo-'), 'owner-repo');
});

test('isNewer', function () {
  assert.strictEqual(panel.isNewer('1.2.0', '1.1.9'), true);
  assert.strictEqual(panel.isNewer('v1.10.0', '1.9.0'), true);
  assert.strictEqual(panel.isNewer('1.0.0', '1.0.0'), false);
  assert.strictEqual(panel.isNewer('1.0.0', 'v1.0.1'), false);
  assert.strictEqual(panel.isNewer('2.0.0-beta', '1.9.9'), true);
  assert.strictEqual(panel.isNewer('1.0.0-beta', '1.0.0'), false, 'nur drei Zifferngruppen zählen');
  assert.strictEqual(panel.isNewer('abc', 'def'), true, 'ohne Versionsnummer: verschieden = neuer');
  assert.strictEqual(panel.isNewer('abc', 'abc'), false);
  assert.strictEqual(panel.isNewer('1.0.0', 'abc'), true);
});

test('hostAllowed', function () {
  ['localhost:3000', '127.0.0.1:3000', '192.168.178.20', '[::1]:3000', 'ipad', 'iPad.local:3000',
    'mein.fritz.box', 'x.lan', 'foo.home.arpa', 'a.localhost', 'mein-ipad.example', 'MEIN-IPAD.EXAMPLE:3000'
  ].forEach(function (h) { assert.strictEqual(panel.hostAllowed(h), true, h); });

  ['evil.example.com', 'evil.example.com:3000', 'localhost.evil.com', '', undefined, null
  ].forEach(function (h) { assert.strictEqual(panel.hostAllowed(h), false, String(h)); });
});
