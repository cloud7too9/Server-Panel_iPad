'use strict';
/*
 * Zugriff auf GitHub ohne Anmeldung. Kein Zustand.
 */

const { httpGet } = require('../network/http-client');
const { GITHUB_API } = require('../../config');
const { PanelError, errText } = require('../../utils/errors');
const { clock } = require('../../utils/time');

// GET auf die GitHub-API; liefert das JSON oder wirft einen PanelError mit verständlichem Text
async function githubApi(apiPath) {
  let r;
  try {
    r = await httpGet(GITHUB_API + apiPath, { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
  } catch (e) {
    throw new PanelError(502, 'GitHub nicht erreichbar: ' + errText(e));
  }
  if (r.status === 200) {
    try {
      return JSON.parse(r.body.toString('utf8'));
    } catch (e) {
      throw new PanelError(502, 'GitHub hat keine gültige Antwort geschickt');
    }
  }
  if (r.status === 404) throw new PanelError(404, 'Repo nicht gefunden. Ist es öffentlich und richtig geschrieben?');
  if ((r.status === 403 || r.status === 429) && r.headers['x-ratelimit-remaining'] === '0') {
    const reset = parseInt(r.headers['x-ratelimit-reset'], 10);
    const when = reset ? ' Wieder möglich ab ' + clock(new Date(reset * 1000)).slice(0, 5) + ' Uhr.' : '';
    throw new PanelError(429, 'GitHub-Limit erreicht (60 Anfragen pro Stunde ohne Anmeldung).' + when);
  }
  throw new PanelError(502, 'GitHub antwortet mit Status ' + r.status);
}

async function downloadAsset(url, name) {
  let r;
  try {
    r = await httpGet(url, { Accept: 'application/octet-stream' });
  } catch (e) {
    throw new PanelError(502, name + ' konnte nicht geladen werden: ' + errText(e));
  }
  if (r.status !== 200) throw new PanelError(502, name + ' konnte nicht geladen werden (Status ' + r.status + ')');
  return r.body;
}

module.exports = { githubApi: githubApi, downloadAsset: downloadAsset };
