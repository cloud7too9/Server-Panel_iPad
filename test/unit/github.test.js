'use strict';
/*
 * GitHub-Zugriff (backend/infrastructure/git) gegen einen nachgebauten Server
 */

const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const net = require('net');
const { execFileSync } = require('child_process');

// Antworten des nachgebauten Servers je Pfad: [Status, Header, Body]
const routes = {};
const server = http.createServer(function (req, res) {
  const r = routes[req.url];
  if (!r) { res.writeHead(404); return res.end('{"message":"Not Found"}'); }
  if (typeof r === 'function') return r(req, res);
  res.writeHead(r[0], r[1]);
  res.end(r[2]);
});

let base;
let github;
let releases;

test.before(async function () {
  await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
  base = 'http://127.0.0.1:' + server.address().port;
  process.env.GITHUB_API = base + '/';
  github = require('../../backend/infrastructure/git/github-client');
  releases = require('../../backend/infrastructure/git/releases');
});

test.after(function () { server.close(); });

function asset(name) {
  return { name: name, browser_download_url: base + '/dl/' + name };
}
const ALL = ['bundle.js', 'bundle.js.sha256', 'host.json'];

function rel(tag, opts) {
  opts = opts || {};
  return {
    tag_name: tag, draft: !!opts.draft, prerelease: !!opts.prerelease,
    published_at: opts.published || null, html_url: opts.url || null,
    assets: (opts.assets || ALL).map(asset).concat([asset('README.md')])
  };
}

function setReleases(repo, list) {
  routes['/repos/' + repo + '/releases?per_page=30'] = [200, { 'Content-Type': 'application/json' }, JSON.stringify(list)];
}

async function rejectsWith(promise, status, message) {
  await assert.rejects(promise, function (e) {
    assert.strictEqual(e.status, status);
    if (message instanceof RegExp) assert.match(e.message, message);
    else assert.strictEqual(e.message, message);
    return true;
  });
}

test('latestRelease: erstes passendes Release je Kanal', async function () {
  setReleases('o/r', [
    rel('v3.0.0', { draft: true }),
    rel('v2.1.0', { prerelease: true, published: '2026-12-01T00:00:00Z', url: 'https://x/2.1.0' }),
    rel('v2.0.0', { assets: ['bundle.js', 'host.json'] }),
    rel('v1.0.0', { published: '2026-11-01T00:00:00Z', url: 'https://x/1.0.0' }),
    rel('v0.9.0')
  ]);
  assert.deepStrictEqual(await releases.latestRelease({ repo: 'o/r', channel: 'stabil' }), {
    tag: 'v1.0.0', version: '1.0.0', prerelease: false, publishedAt: '2026-11-01T00:00:00Z', url: 'https://x/1.0.0',
    assets: { 'bundle.js': base + '/dl/bundle.js', 'bundle.js.sha256': base + '/dl/bundle.js.sha256', 'host.json': base + '/dl/host.json' }
  });
  const pre = await releases.latestRelease({ repo: 'o/r', channel: 'vorab' });
  assert.strictEqual(pre.tag, 'v2.1.0');
  assert.strictEqual(pre.prerelease, true);

  setReleases('o/ohne', [rel('v1.0.0', { assets: ['bundle.js'] }), rel('1.0.0-x', { prerelease: true })]);
  assert.strictEqual(await releases.latestRelease({ repo: 'o/ohne', channel: 'stabil' }), null);
  const tagOhneV = await releases.latestRelease({ repo: 'o/ohne', channel: 'vorab' });
  assert.strictEqual(tagOhneV.version, '1.0.0-x');
  assert.strictEqual(tagOhneV.publishedAt, null);
  assert.strictEqual(tagOhneV.url, null);
});

test('latestRelease: unerwartete Antwort', async function () {
  routes['/repos/o/obj/releases?per_page=30'] = [200, {}, '{"message":"x"}'];
  await rejectsWith(releases.latestRelease({ repo: 'o/obj', channel: 'stabil' }), 502, 'Unerwartete Antwort von GitHub');
});

test('githubApi: Fehlertexte und Status', async function () {
  routes['/a'] = [200, { 'Content-Type': 'application/json' }, '[1,2]'];
  routes['/kaputt'] = [200, {}, '{kein json'];
  routes['/limit'] = [403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1700000000' }, ''];
  routes['/limit429'] = [429, { 'x-ratelimit-remaining': '0' }, ''];
  routes['/verboten'] = [403, { 'x-ratelimit-remaining': '10' }, ''];
  routes['/fehler'] = [500, {}, ''];
  routes['/header'] = function (req, res) {
    res.writeHead(200);
    res.end(JSON.stringify({ accept: req.headers.accept, version: req.headers['x-github-api-version'] }));
  };

  assert.deepStrictEqual(await github.githubApi('/a'), [1, 2]);
  assert.deepStrictEqual(await github.githubApi('/header'), { accept: 'application/vnd.github+json', version: '2022-11-28' });
  await rejectsWith(github.githubApi('/kaputt'), 502, 'GitHub hat keine gültige Antwort geschickt');
  await rejectsWith(github.githubApi('/gibtsnicht'), 404, 'Repo nicht gefunden. Ist es öffentlich und richtig geschrieben?');
  await rejectsWith(github.githubApi('/limit'), 429, /^GitHub-Limit erreicht \(60 Anfragen pro Stunde ohne Anmeldung\)\. Wieder möglich ab \d\d:\d\d Uhr\.$/);
  await rejectsWith(github.githubApi('/limit429'), 429, 'GitHub-Limit erreicht (60 Anfragen pro Stunde ohne Anmeldung).');
  await rejectsWith(github.githubApi('/verboten'), 502, 'GitHub antwortet mit Status 403');
  await rejectsWith(github.githubApi('/fehler'), 502, 'GitHub antwortet mit Status 500');
});

test('GitHub bzw. Download nicht erreichbar', async function () {
  const port = await new Promise(function (resolve) {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', function () { const p = s.address().port; s.close(function () { resolve(p); }); });
  });
  const closed = 'http://127.0.0.1:' + port;
  // Die API-Adresse steht beim Laden fest, daher ein eigener Prozess
  const out = JSON.parse(execFileSync(process.execPath, ['-e',
    'require(' + JSON.stringify(require.resolve('../../backend/infrastructure/git/github-client')) + ').githubApi("/x")' +
    '.catch(function (e) { process.stdout.write(JSON.stringify({ status: e.status, message: e.message })); })'
  ], { env: Object.assign({}, process.env, { GITHUB_API: closed }) }));
  assert.strictEqual(out.status, 502);
  assert.match(out.message, /^GitHub nicht erreichbar: .*ECONNREFUSED/);

  await rejectsWith(github.downloadAsset(closed + '/x', 'bundle.js'), 502, /^bundle\.js konnte nicht geladen werden: .*ECONNREFUSED/);
});

test('downloadAsset', async function () {
  routes['/dl/bundle.js'] = [200, {}, 'inhalt'];
  routes['/dl/umleitung'] = [302, { Location: '/dl/bundle.js' }, ''];
  assert.strictEqual((await github.downloadAsset(base + '/dl/bundle.js', 'bundle.js')).toString(), 'inhalt');
  assert.strictEqual((await github.downloadAsset(base + '/dl/umleitung', 'bundle.js')).toString(), 'inhalt');
  await rejectsWith(github.downloadAsset(base + '/dl/fehlt', 'host.json'), 502, 'host.json konnte nicht geladen werden (Status 404)');
});
