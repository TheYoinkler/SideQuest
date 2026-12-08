import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Logo, Avatar } from '../../shared/ui.jsx';
import { probeHub, registerOnHub, normalizeBase } from '../../shared/client.js';
import { AVATAR_COLORS, AVATAR_ICONS } from '../../core/model.js';
import { native } from '../native.js';
import { ScannerView } from './camera.jsx';

export function Splash() {
  return (
    <div class="splash">
      <div class="logo-in"><Logo size={84} /></div>
      <span class="wordmark">SideQuest</span>
    </div>
  );
}

const Tile = ({ x, y, size, color, icon, r = 0, delay = 0 }) => (
  <span class="art-tile" style={{ left: x + '%', top: y + '%', width: size, height: size, background: color, '--r': r + 'deg', animationDelay: delay + 's', transform: `rotate(${r}deg)` }}>
    <Icon name={icon} size={Math.round(size * 0.46)} stroke={2.3} />
  </span>
);

const SLIDES = [
  {
    title: 'Your town is full of side quests',
    text: 'Libraries, clubs, schools and gyms post missions you can do in real life, near you.',
    art: [
      { x: 8, y: 14, size: 92, color: '#8B7CFF', icon: 'library', r: -8 },
      { x: 58, y: 6, size: 80, color: '#FF7A50', icon: 'trophy', r: 10, delay: 0.6 },
      { x: 30, y: 46, size: 108, color: '#C6F432', icon: 'compass', r: -4, delay: 0.3 },
      { x: 70, y: 52, size: 72, color: '#2FD5B0', icon: 'map-pin', r: 12, delay: 0.9 },
      { x: 4, y: 64, size: 64, color: '#5BB8FF', icon: 'graduation-cap', r: 6, delay: 1.2 },
    ],
  },
  {
    title: 'Do it for real',
    text: 'Read the book, walk the steps, show up at the club. Prove it with a quiz, your step sensor, a QR check-in or a photo.',
    art: [
      { x: 10, y: 8, size: 86, color: '#8B7CFF', icon: 'list-checks', r: -10 },
      { x: 60, y: 16, size: 92, color: '#FF7A50', icon: 'footprints', r: 8, delay: 0.5 },
      { x: 14, y: 52, size: 96, color: '#2FD5B0', icon: 'scan-line', r: 6, delay: 0.8 },
      { x: 62, y: 58, size: 80, color: '#FFC94D', icon: 'camera', r: -8, delay: 0.2 },
    ],
  },
  {
    title: 'Earn real rewards',
    text: 'Level up, collect badges and unlock cinema tickets, hot chocolate and free training from local sponsors.',
    art: [
      { x: 6, y: 18, size: 84, color: '#FF6FA8', icon: 'ticket', r: -12 },
      { x: 56, y: 4, size: 78, color: '#FFC94D', icon: 'coffee', r: 8, delay: 0.4 },
      { x: 32, y: 42, size: 112, color: '#C6F432', icon: 'gift', r: 4, delay: 0.7 },
      { x: 72, y: 58, size: 70, color: '#FF7A50', icon: 'sparkles', r: -6, delay: 1 },
    ],
  },
];

export function Intro({ onDone }) {
  const [i, setI] = useState(0);
  const s = SLIDES[i];
  const startX = useRef(null);
  const next = () => (i < SLIDES.length - 1 ? setI(i + 1) : onDone());
  return (
    <div class="screen" onTouchStart={(e) => { startX.current = e.touches[0].clientX; }} onTouchEnd={(e) => {
      if (startX.current == null) return;
      const dx = e.changedTouches[0].clientX - startX.current;
      if (dx < -50) next();
      if (dx > 50 && i > 0) setI(i - 1);
      startX.current = null;
    }}>
      <div class="intro" key={i}>
        <div class="row">
          <Logo size={34} />
          <span class="wordmark" style={{ fontSize: 22 }}>SideQuest</span>
          <span class="spacer" />
          {i < SLIDES.length - 1 ? <button class="btn ghost small" onClick={onDone}>Skip</button> : null}
        </div>
        <div class="art"><div style={{ position: 'relative', width: '100%', maxWidth: 360, height: 300 }}>{s.art.map((t) => <Tile {...t} />)}</div></div>
        <div class="pager">{SLIDES.map((_, k) => <i class={k === i ? 'on' : ''} />)}</div>
        <h1>{s.title}</h1>
        <p>{s.text}</p>
      </div>
      <div class="cta"><button class="btn primary" onClick={next}>{i < SLIDES.length - 1 ? 'Next' : "Let's go"}<Icon name="arrow-right" size={20} /></button></div>
    </div>
  );
}

export function Connect({ hubHere, onPicked, onBack }) {
  const [mode, setMode] = useState('menu');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [found, setFound] = useState([]);
  const [progress, setProgress] = useState(0);
  const [addr, setAddr] = useState('');
  const [here, setHere] = useState(null);
  const cancel = useRef(false);

  useEffect(() => {
    if (hubHere) probeHub(hubHere).then((x) => x && setHere(x));
    return () => { cancel.current = true; };
  }, []);

  const tryBase = async (raw) => {
    const base = normalizeBase(raw);
    if (!base) { setErr("That doesn't look like a hub address."); return; }
    setBusy(true);
    setErr('');
    const hub = await probeHub(base, 4000);
    setBusy(false);
    if (!hub) {
      setErr(`No SideQuest hub answered at ${base.replace(/^https?:\/\//, '')}. Is the phone on the same Wi-Fi as the hub?`);
      setMode('menu');
      return;
    }
    native.vibrate(40);
    onPicked({ mode: 'hub', base, hubName: hub.hub.name });
  };

  const find = async () => {
    setMode('find');
    setErr('');
    setFound([]);
    setProgress(0);
    cancel.current = false;
    const ip = native.localIp();
    if (!ip) {
      setErr("Couldn't read this phone's Wi-Fi address. Scan the hub's code or type its address instead.");
      setMode('menu');
      return;
    }
    const prefix = ip.split('.').slice(0, 3).join('.');
    const hosts = [];
    for (let k = 1; k < 255; k++) if (`${prefix}.${k}` !== ip) hosts.push(`${prefix}.${k}`);
    const batch = 42;
    for (let k = 0; k < hosts.length && !cancel.current; k += batch) {
      await Promise.all(hosts.slice(k, k + batch).map(async (hst) => {
        const r = await probeHub(`http://${hst}:5050`, 1600);
        if (r) setFound((f) => (f.some((x) => x.base === r.base) ? f : [...f, r]));
      }));
      setProgress(Math.min(1, (k + batch) / hosts.length));
    }
    setProgress(1);
  };

  if (mode === 'scan') {
    return (
      <ScannerView
        title="Scan the hub code"
        hint="Point at the QR code on the SideQuest Hub screen."
        manualLabel="Type the address instead"
        manualPlaceholder="192.168.1.20:5050"
        onClose={() => setMode('menu')}
        onResult={(text) => {
          if (/^https?:\/\//i.test(text) || /^\d+\.\d+\.\d+\.\d+/.test(text)) return tryBase(text);
          setErr("That's not a hub code. Look for the code under “Connect a phone” on the hub.");
          setMode('menu');
          return null;
        }}
      />
    );
  }

  return (
    <div class="screen push">
      <div class="topbar">
        <button class="iconbtn" onClick={onBack} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
        <span class="spacer" />
      </div>
      <div class="scroll pad">
        <h1 style={{ fontSize: 32, margin: '6px 0 8px' }}>Join your town's hub</h1>
        <p class="muted" style={{ margin: '0 0 20px', fontSize: 15.5 }}>Your municipality runs a SideQuest hub. Connect to it to see the missions near you.</p>
        {err ? <div class="banner" style={{ margin: '0 0 14px' }}><Icon name="wifi-off" size={20} /><div><b>Not connected</b>{err}</div></div> : null}
        <div class="stack" style={{ gap: 12 }}>
          {here ? (
            <button class="choice-card primary" onClick={() => onPicked({ mode: 'hub', base: hubHere, hubName: here.hub.name })}>
              <span class="ci"><Icon name="landmark" size={24} /></span>
              <div style={{ flex: 1 }}><b>Join {here.hub.name}</b><small>You opened this page from its hub</small></div>
              <Icon name="arrow-right" size={20} />
            </button>
          ) : null}
          <button class={'choice-card' + (here ? '' : ' primary')} onClick={() => { setErr(''); setMode('scan'); }}>
            <span class="ci"><Icon name="scan-line" size={24} /></span>
            <div style={{ flex: 1 }}><b>Scan the hub code</b><small>It's on the hub computer under “Connect a phone”</small></div>
            <Icon name="chevron-right" size={20} />
          </button>
          {native.isApp ? (
            <button class="choice-card" onClick={find} disabled={mode === 'find' && progress < 1}>
              <span class="ci"><Icon name="wifi" size={24} /></span>
              <div style={{ flex: 1 }}><b>Find hubs on this Wi-Fi</b><small>{mode === 'find' ? (progress < 1 ? `Searching… ${Math.round(progress * 100)}%` : found.length ? `${found.length} found` : 'No hubs found on this network') : 'Searches your network automatically'}</small></div>
              {mode === 'find' && progress < 1 ? <Icon name="loader-circle" size={20} class="spin" /> : <Icon name="chevron-right" size={20} />}
            </button>
          ) : null}
          {mode === 'find' && found.length ? found.map((x) => (
            <button class="hub-found" onClick={() => onPicked({ mode: 'hub', base: x.base, hubName: x.hub.name })}>
              <Logo size={40} />
              <div style={{ flex: 1 }}><b>{x.hub.name}</b><div class="faint" style={{ fontSize: 13 }}>{x.base.replace('http://', '')}</div></div>
              <span class="chip xp">Join</span>
            </button>
          )) : null}
          {mode === 'manual' ? (
            <form class="stack" onSubmit={(e) => { e.preventDefault(); tryBase(addr); }}>
              <input class="input" value={addr} placeholder="192.168.1.20:5050" inputMode="url" onInput={(e) => setAddr(e.target.value)} autoFocus aria-label="Hub address" />
              <button class="btn primary" type="submit" disabled={!addr.trim() || busy}>{busy ? <Icon name="loader-circle" size={20} class="spin" /> : null}Connect</button>
            </form>
          ) : (
            <button class="choice-card" onClick={() => { setErr(''); setMode('manual'); }}>
              <span class="ci"><Icon name="keyboard" size={24} /></span>
              <div style={{ flex: 1 }}><b>Type the address</b><small>Shown on the hub, e.g. 192.168.1.20:5050</small></div>
              <Icon name="chevron-right" size={20} />
            </button>
          )}
          {window.SQ_DUO ? null : (
            <button class="choice-card" style={{ background: 'transparent' }} onClick={() => onPicked({ mode: 'demo', hubName: 'Northvale (demo)' })}>
              <span class="ci" style={{ color: 'var(--gold)' }}><Icon name="sparkles" size={24} /></span>
              <div style={{ flex: 1 }}><b>Explore the demo town</b><small>No hub nearby? Try SideQuest offline</small></div>
              <Icon name="chevron-right" size={20} />
            </button>
          )}
        </div>
        <div style={{ height: 30 }} />
      </div>
    </div>
  );
}

export function Profile({ pick, onBack, onDone, demoStore }) {
  const [name, setName] = useState('');
  const [age, setAge] = useState(14);
  const [school, setSchool] = useState('Northvale School');
  const [cls, setCls] = useState('');
  const [color, setColor] = useState(AVATAR_COLORS[0]);
  const [icon, setIcon] = useState('rocket');
  const [parent, setParent] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const under13 = age < 13;
  const valid = name.trim().length >= 1 && agree && (!under13 || /^\S+@\S+\.\S+$/.test(parent));

  const submit = async () => {
    setBusy(true);
    setErr('');
    const profile = { name: name.trim(), age, school, className: cls.trim().toUpperCase(), avatar: { color, icon }, parentEmail: under13 ? parent.trim() : '' };
    try {
      if (pick.mode === 'demo') {
        const r = demoStore().register(profile, 'Demo app');
        onDone({ mode: 'demo', userId: r.userId, token: r.token, hubName: 'Northvale (demo)' });
      } else {
        const r = await registerOnHub(pick.base, profile, native.isApp ? 'Android app' : 'Web app');
        onDone({ mode: 'hub', base: pick.base, token: r.token, userId: r.userId, hubName: pick.hubName });
      }
      native.vibrate([0, 50, 70, 50]);
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  };

  return (
    <div class="screen push">
      <div class="topbar">
        <button class="iconbtn" onClick={onBack} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
        <span class="chip xp" style={{ marginLeft: 'auto' }}><Icon name={pick.mode === 'demo' ? 'sparkles' : 'landmark'} size={14} />{pick.hubName}</span>
      </div>
      <div class="scroll pad">
        <div class="center" style={{ padding: '4px 0 18px' }}>
          <Avatar user={{ name: name || '?', avatar: { color, icon } }} size={92} />
          <h1 style={{ fontSize: 28, marginTop: 14 }}>{name.trim() ? `Hi ${name.trim()}!` : 'Make your profile'}</h1>
          <div class="muted" style={{ marginTop: 6 }}>Only your first name, age and class are shared with the hub.</div>
        </div>
        <div class="stack" style={{ gap: 18 }}>
          <div class="field">
            <label for="p-name">First name</label>
            <input id="p-name" class="input" value={name} maxLength={24} autoComplete="given-name" placeholder="Your first name" onInput={(e) => setName(e.target.value)} />
          </div>
          <div class="field">
            <span class="lbl">Age</span>
            <div class="stepper">
              <button onClick={() => setAge(Math.max(9, age - 1))} aria-label="Younger"><Icon name="minus" size={22} /></button>
              <div class="v">{age}</div>
              <button onClick={() => setAge(Math.min(17, age + 1))} aria-label="Older"><Icon name="plus" size={22} /></button>
            </div>
          </div>
          {under13 ? (
            <div class="field">
              <label for="p-parent">Parent or guardian's email</label>
              <input id="p-parent" class="input" type="email" value={parent} placeholder="parent@example.com" onInput={(e) => setParent(e.target.value)} />
              <div class="banner info" style={{ margin: 0 }}><Icon name="shield-check" size={20} /><div><b>Under 13? A parent approves first</b>We'll ask them to confirm. You can look around while you wait.</div></div>
            </div>
          ) : null}
          <div class="field">
            <span class="lbl">School</span>
            <div class="pick">
              {['Northvale School', 'Riverside School', 'Other school'].map((s) => <button class={school === s ? 'on' : ''} onClick={() => setSchool(s)}>{s}</button>)}
            </div>
          </div>
          <div class="field">
            <label for="p-class">Class</label>
            <input id="p-class" class="input" value={cls} maxLength={6} placeholder="e.g. 8B" onInput={(e) => setCls(e.target.value)} />
          </div>
          <div class="field">
            <span class="lbl">Avatar</span>
            <div class="swatches">{AVATAR_COLORS.map((c) => <button class={color === c ? 'on' : ''} style={{ background: c }} onClick={() => setColor(c)} aria-label={'Colour ' + c} />)}</div>
            <div class="iconpick" style={{ marginTop: 6 }}>{AVATAR_ICONS.map((ic) => <button class={icon === ic ? 'on' : ''} onClick={() => setIcon(ic)} aria-label={ic}><Icon name={ic} size={20} /></button>)}</div>
          </div>
          <button class={'check' + (agree ? ' on' : '')} onClick={() => setAgree(!agree)} role="checkbox" aria-checked={agree ? 'true' : 'false'}>
            <span class="box2">{agree ? <Icon name="check" size={16} stroke={3} /> : null}</span>
            <span>I agree that {pick.hubName} stores my first name, age, class and mission progress to run SideQuest. I can delete my account at any time.</span>
          </button>
          {err ? <div class="notice bad"><Icon name="triangle-exclamation-point" size={20} /><div>{err}</div></div> : null}
        </div>
        <div style={{ height: 20 }} />
      </div>
      <div class="cta">
        <button class="btn primary" disabled={!valid || busy} onClick={submit}>
          {busy ? <Icon name="loader-circle" size={20} class="spin" /> : null}Start my first quest
        </button>
      </div>
    </div>
  );
}
