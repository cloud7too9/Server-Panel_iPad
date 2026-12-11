'use strict';

const { PanelError } = require('../../utils/errors');

// "owner/repo", "github.com/owner/repo" oder "https://github.com/owner/repo(.git)(/…)"
function parseRepo(input) {
  let s = String(input || '').trim();
  s = s.replace(/^https?:\/\//i, '').replace(/^(www\.)?github\.com\//i, '');
  const parts = s.split(/[/?#]/).filter(Boolean);
  if (parts.length < 2) throw new PanelError(400, 'Bitte das Repo als besitzer/repo oder als GitHub-Link angeben');
  const owner = parts[0];
  const name = parts[1].replace(/\.git$/i, '');
  if (!/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(name)) {
    throw new PanelError(400, 'Ungültiger Repo-Name: ' + owner + '/' + name);
  }
  return owner + '/' + name;
}

// App-ID aus "owner/repo": klein, nur a-z, 0-9 und Bindestriche
function repoId(repo) {
  return repo.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

module.exports = { parseRepo: parseRepo, repoId: repoId };
