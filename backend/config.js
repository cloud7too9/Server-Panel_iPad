'use strict';
/*
 * Einstellungen des Panels: Umgebungsvariablen oder die Standardwerte hier.
 * Keine veränderlichen Zustände.
 */

const path = require('path');
const { baseDir } = require('./start-context');

const PANEL = { name: 'server-panel', version: '0.1.0' };

// Port der Oberfläche
const PANEL_PORT = parseInt(process.env.PANEL_PORT || '3000', 10);
// Wer die Oberfläche öffnen darf: '127.0.0.1' = nur dieses Gerät, '0.0.0.0' = ganzes WLAN.
// Die Apps selbst sind immer im WLAN erreichbar.
const PANEL_BIND = process.env.PANEL_BIND || '127.0.0.1';
// Weitere Hostnamen, unter denen die Oberfläche erreichbar sein darf (kommagetrennt)
const PANEL_HOSTS = (process.env.PANEL_HOSTS || '').split(',').map(function (h) { return h.trim().toLowerCase(); }).filter(Boolean);
// Hier liegen Einstellungen, geladene Versionen und die Daten der Apps.
// Standard: panel-data im Ordner der gestarteten Datei (siehe start-context.js)
const DATA_DIR = path.resolve(process.env.PANEL_DATA || path.join(baseDir, 'panel-data'));
// Alle wie viele Minuten das Panel nach Updates sucht
const CHECK_MINUTES = parseInt(process.env.PANEL_CHECK_MINUTES || '30', 10);
const GITHUB_API = (process.env.GITHUB_API || 'https://api.github.com').replace(/\/+$/, '');

const STATE_FILE = path.join(DATA_DIR, 'state.json');
const MAX_BODY = 1024 * 1024;            // 1 MB pro Anfrage an Panel und Apps
const MAX_DOWNLOAD = 20 * 1024 * 1024;   // 20 MB pro Release-Datei
const LOG_LINES = 300;

module.exports = {
  PANEL: PANEL,
  PANEL_PORT: PANEL_PORT,
  PANEL_BIND: PANEL_BIND,
  PANEL_HOSTS: PANEL_HOSTS,
  DATA_DIR: DATA_DIR,
  STATE_FILE: STATE_FILE,
  CHECK_MINUTES: CHECK_MINUTES,
  GITHUB_API: GITHUB_API,
  MAX_BODY: MAX_BODY,
  MAX_DOWNLOAD: MAX_DOWNLOAD,
  LOG_LINES: LOG_LINES
};
