'use strict';

const fs = require('fs');

// Schreibt erst in eine .tmp-Datei und benennt sie dann um: Die Datei ist nie halb geschrieben.
function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

module.exports = { writeAtomic: writeAtomic };
