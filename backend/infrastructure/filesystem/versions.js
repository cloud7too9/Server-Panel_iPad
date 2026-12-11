'use strict';
/*
 * Verzeichnisoperationen für installierte Versionen. Entscheidet nicht, was gelöscht wird.
 */

const fs = require('fs');
const path = require('path');

// Legt die Dateien in dir ab: erst in dir.tmp schreiben, dann dir ersetzen.
// Schlägt etwas fehl, wird dir.tmp entfernt.
function writeVersion(dir, files) {
  const tmp = dir + '.tmp';
  fs.rmSync(tmp, { recursive: true, force: true });
  try {
    fs.mkdirSync(tmp, { recursive: true });
    Object.keys(files).forEach(function (name) {
      fs.writeFileSync(path.join(tmp, name), files[name]);
    });
    fs.rmSync(dir, { recursive: true, force: true });
    fs.renameSync(tmp, dir);
  } catch (e) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
}

function removeDirectory(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

// Alle Einträge des Ordners; Lesefehler gehen an den Aufrufer
function listDirectories(dir) {
  return fs.readdirSync(dir);
}

module.exports = { writeVersion: writeVersion, removeDirectory: removeDirectory, listDirectories: listDirectories };
