export function when(iso) {
  if (!iso) return 'noch nie';
  var d = new Date(iso);
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var time = pad(d.getHours()) + ':' + pad(d.getMinutes());
  return d.toDateString() === new Date().toDateString() ? 'heute ' + time : pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '. ' + time;
}

export function appUrl(port, host) {
  return location.protocol + '//' + (host || location.hostname) + ':' + port + '/';
}
