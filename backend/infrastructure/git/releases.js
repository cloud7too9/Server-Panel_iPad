'use strict';

const { githubApi } = require('./github-client');
const { REQUIRED_ASSETS } = require('../../../shared/contracts/constants');
const { PanelError } = require('../../utils/errors');

// Neuestes Release des Kanals, das alle nötigen Dateien hat. Liest nur app.repo und app.channel.
async function latestRelease(app) {
  const list = await githubApi('/repos/' + app.repo + '/releases?per_page=30');
  if (!Array.isArray(list)) throw new PanelError(502, 'Unerwartete Antwort von GitHub');
  for (const rel of list) {
    if (rel.draft) continue;
    if (rel.prerelease && app.channel !== 'vorab') continue;
    const assets = {};
    (rel.assets || []).forEach(function (a) {
      if (REQUIRED_ASSETS.indexOf(a.name) !== -1) assets[a.name] = a.browser_download_url;
    });
    if (!REQUIRED_ASSETS.every(function (n) { return assets[n]; })) continue;
    return {
      tag: rel.tag_name,
      version: String(rel.tag_name).replace(/^v/, ''),
      prerelease: !!rel.prerelease,
      publishedAt: rel.published_at || null,
      url: rel.html_url || null,
      assets: assets
    };
  }
  return null;
}

module.exports = { latestRelease: latestRelease };
