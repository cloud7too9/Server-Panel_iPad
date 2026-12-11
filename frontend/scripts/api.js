// Anfrage an die Panel-API. Liefert { status, data }; ohne Verbindung ein Fehler mit network = true.
export function api(method, url, body, timeoutMs) {
  var ctrl = new AbortController();
  var t = setTimeout(function () { ctrl.abort(); }, timeoutMs || 8000);
  var opts = { method: method, signal: ctrl.signal, cache: 'no-store', headers: {} };
  if (method !== 'GET') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body || {});
  }
  return fetch(url, opts).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (data) {
      clearTimeout(t);
      return { status: r.status, data: data };
    });
  }).catch(function () {
    clearTimeout(t);
    var err = new Error('Keine Verbindung zum Panel');
    err.network = true;
    throw err;
  });
}
