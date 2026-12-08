import { h, render } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { httpClient, localClient } from '../shared/client.js';
import { createStore } from '../core/store.js';
import { Icon, Logo } from '../shared/ui.jsx';
import { native } from './native.js';
import { stepsFor } from './steps.js';
import { Splash, Intro, Connect, Profile } from './screens/onboarding.jsx';
import { Home } from './screens/home.jsx';
import { MissionScreen, QuizScreen, StepsScreen, CheckinScreen, PhotoScreen, GlobalScan } from './screens/mission.jsx';
import { Reveal, Wallet, VoucherScreen } from './screens/rewards.jsx';
import { Team } from './screens/team.jsx';
import { Me, SettingsScreen, InboxScreen, PrivacyScreen } from './screens/me.jsx';

const CFG = 'sq.cfg.v1';
const CACHE = 'sq.cache.v1';
const DEMO = 'sq.demo.v1';
const loadJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const saveJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ } };

// Offline demo: the whole hub engine runs inside the app.
let demoStore = null;
export function getDemoStore() {
  if (demoStore) return demoStore;
  let t = null;
  demoStore = createStore({
    state: loadJSON(DEMO),
    persist: (s) => { clearTimeout(t); t = setTimeout(() => saveJSON(DEMO, s), 600); },
  });
  setInterval(() => { try { if (demoStore.getState().settings.simulator) demoStore.simTick(); } catch (e) { /* ignore */ } }, 12000);
  return demoStore;
}

function makeClient(cfg) {
  if (cfg.mode === 'demo') return localClient(getDemoStore(), { userId: cfg.userId });
  return httpClient({ base: cfg.base, token: cfg.token });
}

export function servedByHub() {
  return /^https?:$/.test(location.protocol) && /\/app\/?/.test(location.pathname) ? location.origin : null;
}

function TabBar({ tab, setTab, data }) {
  const vouchers = data ? data.vouchers.filter((v) => v.status === 'active').length : 0;
  const tabs = [['home', 'Quests', 'compass'], ['team', 'Team', 'users'], ['wallet', 'Wallet', 'wallet'], ['me', 'Me', 'circle-user']];
  return (
    <nav class="tabbar">
      {tabs.map(([id, label, icon]) => (
        <button class={tab === id ? 'on' : ''} onClick={() => { setTab(id); native.vibrate(8); }} aria-label={label}>
          <span class="tb-ic"><Icon name={icon} size={21} stroke={tab === id ? 2.4 : 2} /></span>
          {label}
          {id === 'wallet' && vouchers ? <span class="dotn" /> : null}
        </button>
      ))}
    </nav>
  );
}

function Toast({ t, onClose }) {
  useEffect(() => {
    const x = setTimeout(onClose, t.ms || 4200);
    return () => clearTimeout(x);
  }, [t]);
  return (
    <div class={'toast-top' + (t.error ? ' err' : '')} onClick={() => { if (t.onTap) t.onTap(); onClose(); }} role="status">
      {t.error ? <span style={{ color: 'var(--danger)' }}><Icon name="triangle-exclamation-point" size={22} /></span> : <Logo size={34} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <b>{t.title}</b>
        {t.body ? <span>{t.body}</span> : null}
      </div>
    </div>
  );
}

function App() {
  const [boot, setBoot] = useState(true);
  const [cfg, setCfgState] = useState(loadJSON(CFG));
  const [data, setData] = useState(() => (loadJSON(CFG) ? loadJSON(CACHE) : null));
  const [status, setStatus] = useState('connecting');
  const [stack, setStack] = useState([]);
  const [tab, setTab] = useState('home');
  const [overlay, setOverlay] = useState(null);
  const [toast, setToast] = useState(null);
  const [onb, setOnb] = useState({ stage: servedByHub() ? 'intro' : 'intro', pick: null });
  const clientRef = useRef(null);
  const timer = useRef(null);
  const refs = useRef({});
  refs.current = { stack, overlay, tab, cfg, data };

  useEffect(() => { const t = setTimeout(() => setBoot(false), 1300); return () => clearTimeout(t); }, []);

  const setCfg = (c) => {
    if (c) saveJSON(CFG, c); else localStorage.removeItem(CFG);
    setCfgState(c);
  };

  const showToast = useCallback((t) => setToast({ ...t, key: Math.random() }), []);

  const refresh = useCallback(async () => {
    const c = clientRef.current;
    if (!c) return;
    try {
      const d = await c.call('me');
      setData(d);
      saveJSON(CACHE, d);
    } catch (e) {
      if (e.code === 'auth' || e.code === 'no_user') {
        showToast({ title: 'Signed out', body: 'This phone was removed from the hub. Join again to continue.', error: true });
        signOut();
      } else setStatus('offline');
    }
  }, []);
  const refreshSoon = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(refresh, 200); }, [refresh]);

  function signOut() {
    if (clientRef.current) clientRef.current.close();
    clientRef.current = null;
    localStorage.removeItem(CACHE);
    setCfg(null);
    setData(null);
    setStack([]);
    setTab('home');
    setOverlay(null);
    setOnb({ stage: 'connect', pick: null });
  }

  // Connect to the hub (or the demo engine) whenever the account changes.
  useEffect(() => {
    if (!cfg) return undefined;
    const c = makeClient(cfg);
    clientRef.current = c;
    const offStatus = c.onStatus((st) => { setStatus(st); if (st === 'live') refreshSoon(); });
    const off = c.subscribe((evt) => {
      refreshSoon();
      const me = refs.current.cfg && refs.current.cfg.userId;
      const n = evt.notify;
      if (evt.type === 'review' && evt.approved && evt.completion) {
        setOverlay({ type: 'reveal', completion: evt.completion });
        native.vibrate([0, 60, 80, 60]);
        if (!native.isVisible() && n) native.notify(n.title, n.body, 'review');
        return;
      }
      if (n && !n.admin && (!n.users || n.users.includes(me))) {
        showToast({ title: n.title, body: n.body, onTap: evt.missionId ? () => { setStack([{ name: 'mission', id: evt.missionId }]); } : null });
        if (!native.isVisible()) native.notify(n.title, n.body, evt.type + (evt.missionId || ''));
        native.vibrate([0, 40, 60, 40]);
      }
      if (evt.type === 'reset') showToast({ title: 'The hub was reset', body: 'Fresh missions are waiting.' });
    });
    refresh();
    const offLife = native.onLifecycle((st) => { if (st === 'resume') { c.reconnect(); refreshSoon(); } });
    if (cfg.mode === 'hub' && native.isApp && !localStorage.getItem('sq.askedNotif')) {
      localStorage.setItem('sq.askedNotif', '1');
      setTimeout(() => native.requestNotifications(), 1500);
    }
    return () => { off(); offStatus(); offLife(); c.close(); };
  }, [cfg ? cfg.mode + (cfg.base || '') + cfg.userId : '']);

  // Keep step missions in sync while the app is open, even when the tracker screen is closed.
  useEffect(() => {
    if (!data) return undefined;
    const active = data.missions.filter((m) => m.verify === 'steps' && m.mine && m.mine.status === 'active');
    if (!active.length) return undefined;
    native.startSteps();
    const t = setInterval(() => {
      for (const m of active) {
        const { steps } = stepsFor(m.id, m.mine.steps);
        if (steps > m.mine.steps && clientRef.current) {
          clientRef.current.call('steps', m.id, steps).then((r) => {
            if (r && r.completion) setOverlay({ type: 'reveal', completion: r.completion });
            refreshSoon();
          }).catch(() => {});
        }
      }
    }, 20000);
    return () => clearInterval(t);
  }, [data]);

  // Android back button.
  useEffect(() => {
    window.__sqBack = () => {
      const r = refs.current;
      if (r.overlay) { setOverlay(null); return true; }
      if (r.stack.length) { setStack((s) => s.slice(0, -1)); return true; }
      if (r.cfg && r.tab !== 'home') { setTab('home'); return true; }
      return false;
    };
  }, []);

  const app = {
    cfg, data, status, tab, setTab,
    client: () => clientRef.current,
    async call(method, ...args) {
      try {
        const r = await clientRef.current.call(method, ...args);
        if (cfg.mode === 'demo' && method === 'photo' && r && r.id) {
          // No host in demo mode, so a pretend host approves after a few seconds.
          setTimeout(() => { try { getDemoStore().review(r.id, true, 'Looks great!'); } catch (e) { /* already reviewed */ } }, 6000);
        }
        refreshSoon();
        return r;
      } catch (e) {
        showToast({ title: e.code === 'network' ? 'Hub not reachable' : 'Not quite', body: e.message, error: true });
        native.vibrate([0, 30, 50, 30]);
        throw e;
      }
    },
    push: (s) => setStack((st) => [...st, s]),
    pop: () => setStack((st) => st.slice(0, -1)),
    replace: (s) => setStack((st) => [...st.slice(0, -1), s]),
    home: () => { setStack([]); setTab('home'); },
    openMission: (id) => setStack([{ name: 'mission', id }]),
    reveal: (completion) => { setOverlay({ type: 'reveal', completion }); native.vibrate([0, 60, 80, 60]); },
    closeOverlay: () => setOverlay(null),
    toast: showToast,
    refresh,
    signOut,
    demoStore: () => getDemoStore(),
  };

  if (boot) return <div class="app"><Splash /></div>;

  // ---------- onboarding ----------
  if (!cfg) {
    const hubHere = servedByHub();
    return (
      <div class="app">
        {onb.stage === 'intro' ? <Intro onDone={() => setOnb({ stage: 'connect', pick: null })} /> : null}
        {onb.stage === 'connect' ? (
          <Connect
            hubHere={hubHere}
            onBack={() => setOnb({ stage: 'intro', pick: null })}
            onPicked={(pick) => setOnb({ stage: 'profile', pick })}
          />
        ) : null}
        {onb.stage === 'profile' ? (
          <Profile
            pick={onb.pick}
            onBack={() => setOnb({ stage: 'connect', pick: null })}
            onDone={(c) => { setCfg(c); setStack([]); setTab('home'); }}
            demoStore={getDemoStore}
          />
        ) : null}
        {toast ? <Toast key={toast.key} t={toast} onClose={() => setToast(null)} /> : null}
      </div>
    );
  }

  if (!data) {
    return (
      <div class="app">
        <div class="splash">
          <Logo size={64} />
          <div class="muted">{status === 'offline' || status === 'reconnecting' ? `Can't reach ${cfg.hubName || 'the hub'} yet…` : 'Connecting…'}</div>
          {status === 'offline' || status === 'reconnecting' ? (
            <div class="stack" style={{ width: 260 }}>
              <button class="btn small" onClick={refresh}><Icon name="refresh-cw" size={18} />Try again</button>
              <button class="btn ghost small" onClick={signOut}>Use another hub</button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  const top = stack[stack.length - 1];
  const mission = top && top.id ? data.missions.find((m) => m.id === top.id) : null;
  let pushed = null;
  if (top) {
    const props = { app, data, key: top.name + (top.id || '') + stack.length };
    if (top.name === 'mission') pushed = mission ? <MissionScreen {...props} m={mission} /> : null;
    else if (top.name === 'quiz') pushed = mission ? <QuizScreen {...props} m={mission} /> : null;
    else if (top.name === 'steps') pushed = mission ? <StepsScreen {...props} m={mission} /> : null;
    else if (top.name === 'checkin') pushed = mission ? <CheckinScreen {...props} m={mission} /> : null;
    else if (top.name === 'photo') pushed = mission ? <PhotoScreen {...props} m={mission} /> : null;
    else if (top.name === 'voucher') pushed = <VoucherScreen {...props} v={data.vouchers.find((v) => v.id === top.id)} />;
    else if (top.name === 'scan') pushed = <GlobalScan {...props} />;
    else if (top.name === 'settings') pushed = <SettingsScreen {...props} />;
    else if (top.name === 'inbox') pushed = <InboxScreen {...props} />;
    else if (top.name === 'privacy') pushed = <PrivacyScreen {...props} />;
    if (!pushed) pushed = (
      <div class="screen push">
        <div class="empty" style={{ marginTop: 120 }}>
          <span class="ei"><Icon name="search-x" size={28} /></span>
          <h3>This mission is gone</h3>
          <div>The host may have removed it.</div>
          <button class="btn small" onClick={app.pop}>Go back</button>
        </div>
      </div>
    );
  }

  return (
    <div class="app">
      <div class="screen">
        <div class="scroll" key={tab}>
          {tab === 'home' ? <Home app={app} data={data} /> : null}
          {tab === 'team' ? <Team app={app} data={data} /> : null}
          {tab === 'wallet' ? <Wallet app={app} data={data} /> : null}
          {tab === 'me' ? <Me app={app} data={data} /> : null}
        </div>
        <TabBar tab={tab} setTab={setTab} data={data} />
      </div>
      {pushed}
      {overlay && overlay.type === 'reveal' ? <Reveal app={app} data={data} c={overlay.completion} onClose={() => setOverlay(null)} /> : null}
      {toast ? <Toast key={toast.key} t={toast} onClose={() => setToast(null)} /> : null}
    </div>
  );
}

render(<App />, document.getElementById('root'));
