// One interface, two transports: a real hub over HTTP + server-sent events, or the engine
// running locally in the browser (the app's offline demo mode and the web demo).

function hubError(j, fallback) {
  const e = new Error((j && j.error && j.error.message) || fallback);
  e.code = (j && j.error && j.error.code) || 'network';
  return e;
}

export function normalizeBase(input) {
  let s = String(input || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
  try {
    const u = new URL(s);
    if (!u.port && u.protocol === 'http:') u.port = '5050';
    return u.protocol + '//' + u.host;
  } catch (e) {
    return '';
  }
}

export async function probeHub(base, timeoutMs = 2500) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => ctrl && ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(base + '/api/info', { signal: ctrl ? ctrl.signal : undefined, cache: 'no-store' });
    const j = await res.json();
    if (j && j.app === 'sidequest-hub') return { base, ...j };
    return null;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export async function registerOnHub(base, profile, device) {
  let res;
  try {
    res = await fetch(base + '/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile, device }),
    });
  } catch (e) {
    throw hubError(null, "Can't reach the hub. Check that you're on the same Wi-Fi.");
  }
  const j = await res.json().catch(() => null);
  if (!res.ok || !j || j.error) throw hubError(j, 'The hub rejected the sign-up.');
  return j.result;
}

export function httpClient({ base = '', token = null, admin = false }) {
  const listeners = new Set();
  const statusListeners = new Set();
  let status = 'connecting';
  let es = null;
  let closed = false;
  let retryTimer = null;

  const setStatus = (st) => {
    if (st === status) return;
    status = st;
    statusListeners.forEach((l) => l(st));
  };

  async function call(method, ...args) {
    let res;
    try {
      res = await fetch(base + (admin ? '/api/admin/rpc' : '/api/rpc'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { 'X-SQ-Token': token } : {}) },
        body: JSON.stringify({ method, args }),
      });
    } catch (e) {
      setStatus('offline');
      throw hubError(null, "Can't reach the hub right now.");
    }
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || j.error) throw hubError(j, 'The hub could not do that.');
    return j.result;
  }

  function connect() {
    if (closed || typeof EventSource === 'undefined') return;
    const url = base + (admin ? '/api/admin/stream' : '/api/stream?token=' + encodeURIComponent(token || ''));
    es = new EventSource(url);
    es.addEventListener('sq', (ev) => {
      let evt;
      try { evt = JSON.parse(ev.data); } catch (e) { return; }
      setStatus('live');
      listeners.forEach((l) => l(evt));
    });
    es.onopen = () => setStatus('live');
    es.onerror = () => {
      setStatus('reconnecting');
      // EventSource retries on its own, but a closed stream (e.g. 401) needs a manual restart.
      if (es && es.readyState === 2) {
        es.close();
        clearTimeout(retryTimer);
        retryTimer = setTimeout(connect, 3000);
      }
    };
  }
  connect();

  return {
    kind: 'hub',
    base,
    call,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    onStatus(fn) { statusListeners.add(fn); fn(status); return () => statusListeners.delete(fn); },
    get status() { return status; },
    reconnect() { if (es) es.close(); connect(); },
    close() { closed = true; clearTimeout(retryTimer); if (es) es.close(); },
  };
}

// Calls go straight into an engine instance. Results are deep-copied and events are delivered
// asynchronously, so the UI behaves exactly as it would against a real hub.
export function localClient(store, { userId = null, admin = false, latency = 120 } = {}) {
  const listeners = new Set();
  const clone = (o) => (o === undefined ? o : JSON.parse(JSON.stringify(o)));
  const unsub = store.subscribe((evt) => {
    if (!(admin || evt.scope === 'all' || (evt.scope === 'user' && evt.userId === userId))) return;
    const copy = clone(evt);
    setTimeout(() => listeners.forEach((l) => l(copy)), 0);
  });
  return {
    kind: 'local',
    base: '',
    async call(method, ...args) {
      await new Promise((r) => setTimeout(r, latency));
      const fn = store[method];
      if (typeof fn !== 'function') throw Object.assign(new Error('Unknown action'), { code: 'method' });
      return clone(admin ? fn(...args) : fn(userId, ...args));
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    onStatus(fn) { fn('live'); return () => {}; },
    get status() { return 'live'; },
    reconnect() {},
    close() { unsub(); },
  };
}
