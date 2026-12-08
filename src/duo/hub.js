// A SideQuest hub that runs inside a web page: the same engine as the Windows hub,
// answering the frames' API calls (see shim.js) over postMessage instead of HTTP.
import { createStore, STUDENT_METHODS, ADMIN_METHODS } from '../core/store.js';

const HUB_VERSION = '1.0.0';

export function startPageHub({ storageKey = 'sq.duo.v1', onPresence } = {}) {
  const load = () => { try { return JSON.parse(localStorage.getItem(storageKey)); } catch (e) { return null; } };
  let saveTimer = null;
  const store = createStore({
    state: load(),
    persist: (s) => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { try { localStorage.setItem(storageKey, JSON.stringify(s)); } catch (e) { /* storage full or unavailable */ } }, 500);
    },
  });

  const clients = new Set(); // { win, id, admin, userId }
  const online = () => Array.from(new Set(Array.from(clients).filter((c) => c.userId).map((c) => c.userId)));
  const post = (win, msg) => { try { win.postMessage(msg, '*'); } catch (e) { /* frame gone */ } };
  const push = (c, evt) => post(c.win, { sq: 'evt', id: c.id, event: 'sq', data: JSON.stringify(evt) });

  store.subscribe((evt) => {
    for (const c of clients) if (c.admin || evt.scope === 'all' || (evt.scope === 'user' && evt.userId === c.userId)) push(c, evt);
  });
  const presence = () => {
    const ids = online();
    for (const c of clients) if (c.admin) push(c, { type: 'presence', scope: 'admin', online: ids });
    if (onPresence) onPresence(ids.map((id) => store.getState().users.find((u) => u.id === id)).filter(Boolean));
  };

  const ok = (result) => ({ status: 200, body: { result } });
  const fail = (status, e) => ({ status, body: { error: { code: e.code || 'error', message: e.code ? e.message : 'Something went wrong on the hub.' } } });

  function handle(m) {
    const url = new URL(m.path, 'http://hub.local');
    const p = url.pathname;
    let body = {};
    try { body = m.body ? JSON.parse(m.body) : {}; } catch (e) { return fail(400, { code: 'bad_request', message: 'Bad request.' }); }
    const args = Array.isArray(body.args) ? body.args : [];

    if (p === '/api/info') {
      const st = store.getState();
      return { status: 200, body: { app: 'sidequest-hub', version: HUB_VERSION, hub: { id: st.hub.id, name: st.hub.name, short: st.hub.short }, time: Date.now() } };
    }
    if (p === '/api/register' && m.method === 'POST') {
      try { return ok(store.register(body.profile || {}, String(body.device || 'Web').slice(0, 24))); } catch (e) { return fail(400, e); }
    }
    if (p === '/api/rpc' && m.method === 'POST') {
      const userId = store.userForToken(m.headers['x-sq-token'] || body.token);
      if (!userId) return fail(401, { code: 'auth', message: 'This phone is not signed in to this hub any more.' });
      if (!STUDENT_METHODS.includes(body.method)) return fail(400, { code: 'method', message: 'Unknown action.' });
      try { return ok(store[body.method](userId, ...args)); } catch (e) { return fail(400, e); }
    }
    if (p === '/api/admin/network') {
      return ok({ addresses: [], port: 5050, online: online(), note: 'In this web demo the phone beside the console is already connected to this hub.' });
    }
    if (p === '/api/admin/rpc' && m.method === 'POST') {
      if (!ADMIN_METHODS.includes(body.method)) return fail(400, { code: 'method', message: 'Unknown admin action.' });
      try { return ok(body.method === 'adminView' ? store.adminView({ online: online() }) : store[body.method](...args)); } catch (e) { return fail(400, e); }
    }
    return fail(404, { code: 'not_found', message: 'Unknown route.' });
  }

  function subscribe(win, m) {
    const url = new URL(m.path, 'http://hub.local');
    let client = null;
    if (url.pathname === '/api/admin/stream') client = { win, id: m.id, admin: true, userId: null };
    else if (url.pathname === '/api/stream') {
      const userId = store.userForToken(url.searchParams.get('token'));
      if (userId) client = { win, id: m.id, admin: false, userId };
    }
    if (!client) { post(win, { sq: 'closed', id: m.id }); return; }
    clients.add(client);
    post(win, { sq: 'open', id: m.id });
    push(client, { type: 'hello', scope: client.admin ? 'admin' : 'user', time: Date.now() });
    presence();
  }

  window.addEventListener('message', (e) => {
    const m = e.data;
    const win = e.source;
    if (!win || !m || typeof m !== 'object' || typeof m.sq !== 'string') return;
    if (m.sq === 'hello') {
      // A frame (re)loaded: forget the streams its previous page had open.
      let changed = false;
      for (const c of Array.from(clients)) if (c.win === win) { clients.delete(c); changed = true; }
      if (changed) presence();
    } else if (m.sq === 'req') {
      const r = handle(m);
      setTimeout(() => post(win, { sq: 'res', id: m.id, status: r.status, body: JSON.stringify(r.body) }), 60);
    } else if (m.sq === 'sub') {
      subscribe(win, m);
    } else if (m.sq === 'unsub') {
      for (const c of Array.from(clients)) if (c.win === win && c.id === m.id) clients.delete(c);
      presence();
    }
  });

  // The 26 simulated students keep the town busy, as on the real hub.
  setInterval(() => { try { if (store.getState().settings.simulator) store.simTick(); } catch (e) { /* ignore */ } }, 11000);

  return { store, online };
}
