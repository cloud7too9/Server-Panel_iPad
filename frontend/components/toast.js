import { $ } from '../scripts/dom.js';

export function toast(msg) {
  var el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(function () { el.classList.remove('show'); }, 4500);
}
