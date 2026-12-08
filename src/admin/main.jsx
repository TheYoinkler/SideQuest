import { h, render } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { httpClient } from '../shared/client.js';
import { Icon, Logo, QR, Avatar, useNow } from '../shared/ui.jsx';
import { Toasts, Modal, Btn } from './parts.jsx';
import { go, hubUrl, PairPanel, desktop } from './common.jsx';
import { Overview } from './overview.jsx';
import { Missions } from './missions.jsx';
import { Builder } from './builder.jsx';
import { Approvals } from './approvals.jsx';
import { Rewards } from './rewards.jsx';
import { People, Partners } from './people.jsx';
import { Settings } from './settings.jsx';
import { Wall } from './wall.jsx';

const client = window.SQ_ADMIN_CLIENT || httpClient({ base: '', admin: true });

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  return { name: parts[0] || 'overview', id: parts[1] || null, sub: parts[2] || null };
}

function useHub() {
  const [view, setView] = useState(null);
  const [network, setNetwork] = useState(null);
  const [status, setStatus] = useState('connecting');
  const [toasts, setToasts] = useState([]);
  const viewRef = useRef(null);
  const timer = useRef(null);

  const toast = useCallback((t) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((ts) => [...ts.slice(-3), { id, ...t }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.ms || 7000);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const v = await client.call('adminView');
      viewRef.current = v;
      setView(v);
    } catch (e) {
      setStatus('offline');
    }
  }, []);
  const refreshSoon = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(refresh, 220);
  }, [refresh]);

  const loadNetwork = useCallback(async () => {
    if (client.kind === 'local') {
      setNetwork(window.SQ_DEMO_NETWORK || { addresses: [], port: 5050, online: [] });
      return;
    }
    try {
      const r = await fetch('/api/admin/network', { cache: 'no-store' });
      const j = await r.json();
      setNetwork(j.result);
    } catch (e) { /* hub restarting */ }
  }, []);

  useEffect(() => {
    refresh();
    loadNetwork();
    const offStatus = client.onStatus(setStatus);
    const off = client.subscribe((evt) => {
      if (evt.type === 'presence') {
        setNetwork((n) => (n ? { ...n, online: evt.online } : n));
        refreshSoon();
        return;
      }
      refreshSoon();
      if (evt.notify && evt.notify.admin) {
        toast({
          title: evt.notify.title, body: evt.notify.body, icon: evt.type === 'approval' ? 'camera' : 'user-plus',
          action: evt.type === 'approval' ? { label: 'Review', run: () => go('approvals') } : { label: 'Open', run: () => go('people') },
        });
      }
      // Highlight what real phones (not the simulator) are doing.
      if (evt.type === 'feed' && evt.item && evt.item.userId && viewRef.current) {
        const v = viewRef.current;
        const u = v.users.find((x) => x.id === evt.item.userId);
        if (u && !u.sim) {
          const m = v.missions.find((x) => x.id === evt.item.missionId);
          const t = {
            complete: [`${u.name} completed a mission`, m ? `${m.title} · +${m.xp} XP` : '', 'circle-check'],
            join: [`${u.name} joined a mission`, m ? m.title : '', 'log-in'],
            redeem: [`${u.name} redeemed a reward`, 'Voucher marked as used', 'ticket'],
            levelup: [`${u.name} levelled up!`, `Now level ${evt.item.level}`, 'trending-up'],
            signup: [`New phone connected`, `${u.name} (${u.age}) joined SideQuest`, 'smartphone'],
          }[evt.item.kind];
          if (t) toast({ title: t[0], body: t[1], icon: t[2], ms: 6000 });
        }
      }
      if (evt.type === 'reset') toast({ title: 'Demo data reset', body: 'Fresh seed loaded. Connected phones stay signed in.', icon: 'rotate-ccw' });
    });
    const t = setInterval(loadNetwork, 15000);
    return () => { off(); offStatus(); clearInterval(t); };
  }, []);

  const call = useCallback(async (method, ...args) => {
    try {
      const r = await client.call(method, ...args);
      refreshSoon();
      return r;
    } catch (e) {
      toast({ title: 'That did not work', body: e.message, error: true });
      throw e;
    }
  }, []);

  return { view, network, status, toasts, setToasts, toast, call, refresh, client };
}


function PairModal({ network, onClose, users }) {
  const online = new Set((network && network.online) || []);
  const devices = (users || []).filter((u) => !u.sim);
  return (
    <Modal title="Connect a phone" onClose={onClose} width="600px">
      <PairPanel network={network} />
      <div class="card" style={{ padding: 14, boxShadow: 'none', background: '#FAFBFD' }}>
        <div class="lbl" style={{ marginBottom: 8 }}>Phones on this hub</div>
        {devices.length ? devices.map((u) => (
          <div class="row" style={{ padding: '6px 0' }}>
            <Avatar user={u} size={28} />
            <span style={{ flex: 1 }}>{u.name} <span class="faint small">· {u.device}</span></span>
            <span class="row small" style={{ gap: 6 }}><span class={'dot' + (online.has(u.id) ? ' live' : '')} />{online.has(u.id) ? 'Online' : 'Offline'}</span>
          </div>
        )) : <div class="muted small">No phones yet. The 26 students you see elsewhere are simulated.</div>}
      </div>
      <details class="small muted">
        <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--text)' }}>Phone can't connect?</summary>
        <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
          <li>When Windows asks, allow SideQuest Hub on <b>private networks</b>.</li>
          <li>School and guest Wi-Fi often block phones from talking to laptops. Use your phone's hotspot and connect this computer to it.</li>
          <li>Pick another address above if this computer has several networks.</li>
        </ul>
      </details>
    </Modal>
  );
}

const NAV = [
  ['overview', 'Overview', 'layout-dashboard'],
  ['missions', 'Missions', 'flag'],
  ['approvals', 'Approvals', 'clipboard-check'],
  ['rewards', 'Rewards', 'gift'],
  ['people', 'Young people', 'users'],
  ['partners', 'Partners', 'handshake'],
  ['settings', 'Settings', 'settings'],
];

function App() {
  const hub = useHub();
  const [route, setRoute] = useState(parseRoute());
  const [pairOpen, setPairOpen] = useState(false);
  const now = useNow(15000);
  useEffect(() => {
    const on = () => setRoute(parseRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  hub.openPair = () => setPairOpen(true);

  const v = hub.view;
  if (!v) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 14 }}>
        <Logo size={56} />
        <div class="muted">{hub.status === 'offline' ? 'Waiting for the hub to start…' : 'Loading SideQuest Hub…'}</div>
      </div>
    );
  }
  if (route.name === 'wall') {
    // In the desktop app the wall can live in its own window (e.g. on a projector); closing it closes that window.
    const ownWindow = window.sqDesktop && /[?&]wall=1/.test(location.search);
    return <Wall hub={hub} onClose={() => (ownWindow ? window.sqDesktop.closeWindow() : go('overview'))} />;
  }

  const online = (hub.network && hub.network.online) || [];
  const counts = { missions: v.stats.live, approvals: v.stats.pending, people: v.stats.consentPending };
  let page;
  const r = route;
  if (r.name === 'missions' && (r.id === 'new' || r.sub === 'edit')) page = <Builder hub={hub} key={r.id + (r.sub || '')} editId={r.id === 'new' ? null : r.id} presetHost={r.id === 'new' ? r.sub : null} />;
  else if (r.name === 'missions') page = <Missions hub={hub} now={now} openId={r.id} />;
  else if (r.name === 'approvals') page = <Approvals hub={hub} now={now} />;
  else if (r.name === 'rewards') page = <Rewards hub={hub} now={now} />;
  else if (r.name === 'people') page = <People hub={hub} now={now} openId={r.id} />;
  else if (r.name === 'partners') page = <Partners hub={hub} />;
  else if (r.name === 'settings') page = <Settings hub={hub} />;
  else page = <Overview hub={hub} now={now} />;

  return (
    <div class="shell">
      <aside class="side">
        <div class="brand">
          <Logo size={36} />
          <div>
            <span class="wordmark">SideQuest</span>
            <small>Hub · {v.hub.short}</small>
          </div>
        </div>
        <nav class="nav">
          {NAV.map(([id, label, icon]) => (
            <a href={'#/' + id} class={r.name === id ? 'on' : ''}>
              <Icon name={icon} size={18} />
              {label}
              {counts[id] ? <span class="count">{counts[id]}</span> : null}
            </a>
          ))}
          <div class="sep" />
          <a href="#/wall"><Icon name="monitor" size={18} />Live Wall</a>
          <a href="javascript:void 0" onClick={(e) => { e.preventDefault(); setPairOpen(true); }}><Icon name="smartphone" size={18} />Connect a phone</a>
        </nav>
        <div class="hubcard">
          <strong>{v.hub.name}</strong>
          <div class="row"><span class={'dot ' + (hub.status === 'live' ? 'live' : 'warn')} />{hub.status === 'live' ? 'Hub live' : hub.status === 'offline' ? 'Hub offline' : 'Reconnecting…'} · {online.length} phone{online.length === 1 ? '' : 's'} online</div>
          <div class="row" style={{ marginTop: 4 }}><Icon name={v.settings.simulator ? 'activity' : 'pause'} size={13} />{v.settings.simulator ? 'Demo activity on' : 'Demo activity paused'}</div>
        </div>
      </aside>
      <main class="main">{page}</main>
      {pairOpen ? <PairModal network={hub.network} users={v.users} onClose={() => setPairOpen(false)} /> : null}
      <Toasts items={hub.toasts} onDismiss={(id) => hub.setToasts((ts) => ts.filter((t) => t.id !== id))} />
    </div>
  );
}

render(<App />, document.getElementById('root'));
