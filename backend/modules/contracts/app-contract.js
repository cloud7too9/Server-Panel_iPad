'use strict';
/*
 * Vertrag von bundle.js: module.exports = { name, version, init(ctx), handle(req), stop() }.
 * Geprüft werden wie bisher nur init und handle; stop ist optional.
 */

const { PanelError } = require('../../utils/errors');
const { REQUIRED_ASSETS } = require('../../../shared/contracts/constants');

function validateAppModule(mod) {
  if (!mod || typeof mod.init !== 'function' || typeof mod.handle !== 'function') {
    throw new PanelError(500, 'bundle.js erfüllt den Vertrag nicht: init() und handle() fehlen');
  }
}

function getRequiredAssets() {
  return REQUIRED_ASSETS.slice();
}

module.exports = { validateAppModule: validateAppModule, getRequiredAssets: getRequiredAssets };
