// SideQuest Hub server. Runs on the host's computer, serves the admin console to the
// computer itself and a small JSON API + live event stream to phones on the same network.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { createStore, STUDENT_METHODS, ADMIN_METHODS } from '../core/store.js';

export const HUB_VERSION = '1.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8',
};

const isLocal = (req) => {
  const a = req.socket.remoteAddress || '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
};

export function lanAddresses() {
  const out = [];
  const ifaces = os.networkInterfaces();
  for (const [name, list] of Object.entries(ifaces)) {
    for (const a of list || []) {
      if (!(a.family === 'IPv4' || a.family === 4) || a.internal) continue;
      const virtual = /vethernet|virtualbox|vmware|vbox|docker|wsl|hyper-v|loopback|tailscale|zerotier|hamachi|vpn|utun|tun|tap|bridge|br-|veth|npcap/i.test(name);
      const priv = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address);
      const linkLocal = a.address.startsWith('169.254.');
      const wireless = /wi-?fi|wlan|wireless|wl/i.test(name);
      let score = 0;
      if (priv) score += 4;
      if (!virtual) score += 4;
      if (!linkLocal) score += 2;
      if (wireless) score += 1;
      if (a.address.startsWith('192.168.')) score += 1;
      out.push({ name, address: a.address, virtual, private: priv, score });
    }
  }
  out.sort((x, y) => y.score - x.score);
  return out;
}

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': typeof body === 'string' || Buffer.isBuffer(body) ? headers['Content-Type'] || 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(data);
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, X-SQ-Token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '600',
};

function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error('Upload too large'), { code: 'too_large' })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(Object.assign(new Error('Bad JSON'), { code: 'bad_json' })); }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, root, rel) {
  const clean = path.normalize(decodeURIComponent(rel)).replace(/^([/\\])+/, '');
  if (clean.startsWith('..')) return send(res, 403, 'Forbidden');
  let file = path.join(root, clean);
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  } catch (e) {
    return send(res, 404, 'Not found');
  }
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found');
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.woff2' ? 'public, max-age=86400' : 'no-cache',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(buf);
  });
}

export async function startHub(options = {}) {
  const {
    port: preferredPort = 5050,
    dataDir = path.join(os.homedir(), 'SideQuestHub'),
    webDir,
    log = (...a) => console.log(...a),
    host = '0.0.0.0',
  } = options;

  fs.mkdirSync(dataDir, { recursive: true });
  const uploadsDir = path.join(dataDir, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const dataFile = path.join(dataDir, 'hub-data.json');

  let saved = null;
  try { saved = JSON.parse(fs.readFileSync(dataFile, 'utf8')); } catch (e) { saved = null; }

  let saveTimer = null;
  function saveNow() {
    try {
      const tmp = dataFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(store.getState()));
      fs.renameSync(tmp, dataFile);
    } catch (e) {
      log('Could not save hub data:', e.message);
    }
  }
  const store = createStore({ state: saved, persist: () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 400); } });
  if (!saved || saved.v !== store.getState().v) saveNow();

  // ---------- live event stream ----------
  const clients = new Set();
  const online = () => Array.from(new Set(Array.from(clients).filter((c) => c.userId).map((c) => c.userId)));
  const writeEvt = (c, evt) => { try { c.res.write(`event: sq\ndata: ${JSON.stringify(evt)}\n\n`); } catch (e) { /* closed */ } };

  store.subscribe((evt) => {
    for (const c of clients) {
      if (c.admin || evt.scope === 'all' || (evt.scope === 'user' && evt.userId === c.userId)) writeEvt(c, evt);
    }
  });
  const presence = () => { for (const c of clients) if (c.admin) writeEvt(c, { type: 'presence', scope: 'admin', online: online() }); };

  function openStream(req, res, client) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...CORS,
    });
    res.write(`retry: 2000\n\n`);
    client.res = res;
    clients.add(client);
    writeEvt(client, { type: 'hello', scope: client.admin ? 'admin' : 'user', time: Date.now() });
    presence();
    req.on('close', () => { clients.delete(client); presence(); });
  }
  const heartbeat = setInterval(() => { for (const c of clients) { try { c.res.write(': ping\n\n'); } catch (e) { /* closed */ } } }, 20000);

  // ---------- simulator ----------
  let nextSim = Date.now() + 5000;
  const simTimer = setInterval(() => {
    const st = store.getState().settings;
    if (!st.simulator) return;
    if (Date.now() < nextSim) return;
    nextSim = Date.now() + (7000 + Math.random() * 9000) / (st.simSpeed || 1);
    try { store.simTick(); } catch (e) { log('Simulator error:', e.message); }
  }, 1000);

  // ---------- photos ----------
  function storePhoto(dataUrl) {
    const m = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(dataUrl || '');
    if (!m) return dataUrl;
    const ext = m[1].toLowerCase() === 'png' ? 'png' : m[1].toLowerCase() === 'webp' ? 'webp' : 'jpg';
    const name = crypto.randomBytes(9).toString('hex') + '.' + ext;
    fs.writeFileSync(path.join(uploadsDir, name), Buffer.from(m[2], 'base64'));
    return '/uploads/' + name;
  }

  function describe(method, args, userId) {
    const st = store.getState();
    const u = st.users.find((x) => x.id === userId);
    const m = args && typeof args[0] === 'string' ? st.missions.find((x) => x.id === args[0]) : null;
    return `${u ? u.name : 'device'} → ${method}${m ? ' “' + m.title + '”' : ''}`;
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://local');
    const p = url.pathname;
    const local = isLocal(req);

    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }

    if (p === '/api/info') {
      const st = store.getState();
      return send(res, 200, { app: 'sidequest-hub', version: HUB_VERSION, hub: { id: st.hub.id, name: st.hub.name, short: st.hub.short }, time: Date.now() }, CORS);
    }

    if (p === '/api/register' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const device = String(body.device || 'Web').slice(0, 24);
        const result = store.register(body.profile || {}, device);
        log(`New member: ${body.profile && body.profile.name} (${device})`);
        return send(res, 200, { result }, CORS);
      } catch (e) {
        return send(res, 400, { error: { code: e.code || 'error', message: e.message } }, CORS);
      }
    }

    if (p === '/api/rpc' && req.method === 'POST') {
      let body;
      try { body = await readBody(req); } catch (e) { return send(res, 413, { error: { code: e.code, message: e.message } }, CORS); }
      const token = req.headers['x-sq-token'] || body.token;
      const userId = store.userForToken(token);
      if (!userId) return send(res, 401, { error: { code: 'auth', message: 'This phone is not signed in to this hub any more.' } }, CORS);
      const { method } = body;
      const args = Array.isArray(body.args) ? body.args : [];
      if (!STUDENT_METHODS.includes(method)) return send(res, 400, { error: { code: 'method', message: 'Unknown action.' } }, CORS);
      try {
        if (method === 'photo' && args[1] && args[1].photo) args[1] = { ...args[1], photo: storePhoto(args[1].photo) };
        const result = store[method](userId, ...args);
        if (method !== 'me' && method !== 'markInboxRead') log(describe(method, args, userId));
        return send(res, 200, { result }, CORS);
      } catch (e) {
        if (!e.code) log('Error in', method, e);
        return send(res, 400, { error: { code: e.code || 'error', message: e.code ? e.message : 'Something went wrong on the hub.' } }, CORS);
      }
    }

    if (p === '/api/stream') {
      const userId = store.userForToken(url.searchParams.get('token'));
      if (!userId) return send(res, 401, { error: { code: 'auth', message: 'Not signed in.' } }, CORS);
      return openStream(req, res, { admin: false, userId });
    }

    // ---------- admin: only from this computer ----------
    if (p.startsWith('/api/admin/')) {
      if (!local) return send(res, 403, { error: { code: 'forbidden', message: 'The admin console only works on the hub computer.' } });
      if (p === '/api/admin/stream') return openStream(req, res, { admin: true, userId: null });
      if (p === '/api/admin/network') {
        return send(res, 200, { result: { addresses: lanAddresses(), port: server.address().port, online: online() } });
      }
      if (p === '/api/admin/rpc' && req.method === 'POST') {
        let body;
        try { body = await readBody(req); } catch (e) { return send(res, 413, { error: { code: e.code, message: e.message } }); }
        const { method } = body;
        const args = Array.isArray(body.args) ? body.args : [];
        if (!ADMIN_METHODS.includes(method)) return send(res, 400, { error: { code: 'method', message: 'Unknown admin action.' } });
        try {
          const result = method === 'adminView' ? store.adminView({ online: online() }) : store[method](...args);
          if (method !== 'adminView' && method !== 'findVoucher') log(`Admin → ${method}`);
          return send(res, 200, { result });
        } catch (e) {
          if (!e.code) log('Error in', method, e);
          return send(res, 400, { error: { code: e.code || 'error', message: e.code ? e.message : 'Something went wrong on the hub.' } });
        }
      }
      return send(res, 404, { error: { code: 'not_found', message: 'Unknown admin route.' } });
    }

    if (p.startsWith('/uploads/')) {
      const name = path.basename(p);
      return serveStatic(res, uploadsDir, name);
    }

    if (webDir) {
      if (p === '/' || p === '') {
        res.writeHead(302, { Location: local ? '/admin/' : '/app/' });
        return res.end();
      }
      if (p === '/admin' || p === '/app') { res.writeHead(302, { Location: p + '/' }); return res.end(); }
      if (p.startsWith('/admin/')) {
        if (!local) return send(res, 403, 'The SideQuest admin console only opens on the hub computer. Phones: open /app/ instead.');
        return serveStatic(res, path.join(webDir, 'admin'), p.slice('/admin/'.length) || 'index.html');
      }
      if (p.startsWith('/app/')) return serveStatic(res, path.join(webDir, 'app'), p.slice('/app/'.length) || 'index.html');
      if (p.startsWith('/fonts/')) return serveStatic(res, path.join(webDir, 'fonts'), p.slice('/fonts/'.length));
    }
    return send(res, 404, 'Not found');
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      log('Request failed:', e);
      try { send(res, 500, { error: { code: 'server', message: 'Hub error' } }); } catch (x) { /* ignore */ }
    });
  });
  server.keepAliveTimeout = 65000;

  const port = await new Promise((resolve, reject) => {
    let attempt = 0;
    const tryListen = (pnum) => {
      const onError = (err) => {
        server.removeListener('listening', onListening);
        if (err.code === 'EADDRINUSE' && attempt < 15) { attempt++; tryListen(pnum + 1); } else reject(err);
      };
      const onListening = () => { server.removeListener('error', onError); resolve(server.address().port); };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(pnum, host);
    };
    tryListen(preferredPort);
  });

  const best = lanAddresses()[0];
  const info = {
    port,
    localUrl: `http://localhost:${port}`,
    lanUrl: best ? `http://${best.address}:${port}` : null,
    dataDir,
  };
  log(`SideQuest Hub running on ${info.localUrl}${info.lanUrl ? ' · phones: ' + info.lanUrl + '/app/' : ''}`);

  return {
    ...info,
    store,
    online,
    close() {
      clearInterval(heartbeat);
      clearInterval(simTimer);
      clearTimeout(saveTimer);
      saveNow();
      for (const c of clients) { try { c.res.end(); } catch (e) { /* ignore */ } }
      return new Promise((r) => server.close(() => r()));
    },
  };
}

// Run directly: `node src/hub/server.js`
const isMain = typeof process !== 'undefined' && process.argv[1] && /server\.(js|mjs|cjs)$/.test(process.argv[1]) && !process.versions.electron;
if (isMain) {
  const webDir = process.env.SQ_WEB || path.resolve(process.cwd(), 'dist/web');
  const dataDir = process.env.SQ_DATA || path.resolve(process.cwd(), '.hubdata');
  startHub({ port: Number(process.env.PORT) || 5050, webDir, dataDir }).catch((e) => { console.error(e); process.exit(1); });
}
