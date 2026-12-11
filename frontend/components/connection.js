import { $ } from '../scripts/dom.js';

export function setConnected(on) {
  $('conn').className = 'pill ' + (on ? 'on' : 'off');
  $('conn-text').textContent = on ? 'Verbunden' : 'Getrennt';
}
