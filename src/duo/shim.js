// Loaded first inside both frames of the web demo. It routes the apps' "/api/..." calls
// (fetch and EventSource) to the hub running in the parent page via postMessage,
// so the admin console and the phone app run unchanged, exactly as they do against a real hub.
(function () {
  var hub = window.parent;
  if (!hub || hub === window) return;
  window.SQ_DUO = true;

  var API = /\/api\/(info|register|rpc|stream|admin\/)/;
  // location.origin is "null" in a sandboxed frame, so compare against the URL's own origin.
  var ORIGIN = new URL(location.href).origin;
  var pending = new Map();
  var streams = new Map();
  var seq = 0;
  function nextId() { return 'q' + (++seq) + Math.random().toString(36).slice(2, 7); }
  function apiPath(url) {
    try {
      var u = new URL(url, location.href);
      return u.origin === ORIGIN && API.test(u.pathname) ? u.pathname.slice(u.pathname.indexOf('/api/')) + u.search : null;
    } catch (e) { return null; }
  }
  function abortError() {
    try { return new DOMException('Aborted', 'AbortError'); } catch (e) { var x = new Error('Aborted'); x.name = 'AbortError'; return x; }
  }

  window.addEventListener('message', function (e) {
    if (e.source !== hub) return;
    var m = e.data;
    if (!m || typeof m !== 'object' || typeof m.sq !== 'string') return;
    if (m.sq === 'res') {
      var done = pending.get(m.id);
      if (done) { pending.delete(m.id); done(m); }
    } else if (m.sq === 'open' || m.sq === 'evt' || m.sq === 'closed') {
      var s = streams.get(m.id);
      if (s) s._msg(m);
    }
  });
  hub.postMessage({ sq: 'hello' }, '*');

  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    init = init || {};
    var url = typeof input === 'string' ? input : input && input.url;
    var path = apiPath(url);
    if (!path) return realFetch(input, init);
    return new Promise(function (resolve, reject) {
      var id = nextId();
      var signal = init.signal;
      if (signal && signal.aborted) return reject(abortError());
      function onAbort() { pending.delete(id); reject(abortError()); }
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      var headers = {};
      var h = init.headers;
      if (h && typeof h.forEach === 'function' && !Array.isArray(h)) h.forEach(function (v, k) { headers[String(k).toLowerCase()] = v; });
      else if (h) (Array.isArray(h) ? h : Object.entries(h)).forEach(function (kv) { headers[String(kv[0]).toLowerCase()] = kv[1]; });
      pending.set(id, function (m) {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve(new Response(m.body, { status: m.status, headers: { 'Content-Type': 'application/json' } }));
      });
      hub.postMessage({ sq: 'req', id: id, path: path, method: String(init.method || 'GET').toUpperCase(), headers: headers, body: typeof init.body === 'string' ? init.body : null }, '*');
    });
  };

  var RealEventSource = window.EventSource;
  function DuoEventSource(url) {
    var path = apiPath(url);
    if (!path) return new RealEventSource(url);
    this.url = String(url);
    this.readyState = 0;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this._l = {};
    this._id = nextId();
    streams.set(this._id, this);
    hub.postMessage({ sq: 'sub', id: this._id, path: path }, '*');
  }
  DuoEventSource.CONNECTING = 0;
  DuoEventSource.OPEN = 1;
  DuoEventSource.CLOSED = 2;
  DuoEventSource.prototype.addEventListener = function (type, fn) { (this._l[type] = this._l[type] || new Set()).add(fn); };
  DuoEventSource.prototype.removeEventListener = function (type, fn) { if (this._l[type]) this._l[type].delete(fn); };
  DuoEventSource.prototype._emit = function (type, ev) {
    var self = this;
    var handler = this['on' + type];
    if (typeof handler === 'function') handler.call(this, ev);
    if (this._l[type]) this._l[type].forEach(function (fn) { fn.call(self, ev); });
  };
  DuoEventSource.prototype._msg = function (m) {
    if (m.sq === 'open') {
      this.readyState = 1;
      this._emit('open', new Event('open'));
    } else if (m.sq === 'evt') {
      this._emit(m.event || 'message', new MessageEvent(m.event || 'message', { data: m.data }));
    } else if (m.sq === 'closed') {
      this.readyState = 2;
      streams.delete(this._id);
      this._emit('error', new Event('error'));
    }
  };
  DuoEventSource.prototype.close = function () {
    if (this.readyState === 2) return;
    this.readyState = 2;
    streams.delete(this._id);
    hub.postMessage({ sq: 'unsub', id: this._id }, '*');
  };
  window.EventSource = DuoEventSource;
})();
