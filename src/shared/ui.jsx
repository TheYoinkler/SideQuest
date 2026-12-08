import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import qrcode from 'qrcode-generator';
import { ICONS } from './icons.js';

export function Icon({ name, size = 20, stroke = 2, class: cls, style, title }) {
  const nodes = ICONS[name] || ICONS['circle'];
  return (
    <svg
      class={'ic' + (cls ? ' ' + cls : '')}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width={stroke}
      stroke-linecap="round"
      stroke-linejoin="round"
      style={style}
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      {nodes.map(([tag, attrs], i) => h(tag, { key: i, ...attrs }))}
    </svg>
  );
}

// The SideQuest mark: a dotted route from a start point to a flag.
export function Logo({ size = 32, bg = '#C6F432', fg = '#0D0E17', class: cls }) {
  return (
    <svg class={cls} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="SideQuest">
      <rect width="64" height="64" rx="16" fill={bg} />
      <path d="M17 47 C 17 35, 32 40, 32 30 S 42 21, 44 21" fill="none" stroke={fg} stroke-width="4.5" stroke-linecap="round" stroke-dasharray="0.01 8.2" />
      <circle cx="17" cy="47" r="5" fill={fg} />
      <path d="M44 14 V 33" stroke={fg} stroke-width="4" stroke-linecap="round" />
      <path d="M45.5 13.5 H 55 L 51.6 18.7 L 55 23.9 H 45.5 Z" fill={fg} />
    </svg>
  );
}

export function Wordmark({ dark = false, size = 20 }) {
  return (
    <span class="wordmark" style={{ fontSize: size + 'px' }}>
      Side<span style={{ color: dark ? '#C6F432' : 'inherit', opacity: dark ? 1 : 0.55 }}>Quest</span>
    </span>
  );
}

export function Avatar({ user, size = 36, ring }) {
  if (!user) return <span class="avatar" style={{ width: size, height: size }} />;
  const a = user.avatar || { color: '#C6F432', icon: 'star' };
  const initial = (user.name || '?').trim().charAt(0).toUpperCase();
  return (
    <span
      class={'avatar' + (ring ? ' ring' : '')}
      style={{ width: size + 'px', height: size + 'px', background: a.color, fontSize: Math.round(size * 0.42) + 'px' }}
      title={user.name}
    >
      {a.icon && size >= 28 ? <Icon name={a.icon} size={Math.round(size * 0.5)} stroke={2.2} /> : initial}
    </span>
  );
}

export function HostMark({ host, size = 28, radius }) {
  if (!host) return null;
  return (
    <span class="hostmark" style={{ width: size + 'px', height: size + 'px', background: host.color, borderRadius: (radius || Math.round(size * 0.3)) + 'px' }} title={host.name}>
      <Icon name={host.icon || 'building'} size={Math.round(size * 0.56)} stroke={2.2} />
    </span>
  );
}

// QR code drawn as SVG with rounded modules and rounded finder patterns.
export function QR({ text, size = 200, fg = '#0D0E17', bg = '#FFFFFF', accent, margin = 2, label }) {
  const qr = qrcode(0, 'M');
  qr.addData(String(text || ''));
  qr.make();
  const n = qr.getModuleCount();
  const total = n + margin * 2;
  const inFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!qr.isDark(r, c) || inFinder(r, c)) continue;
      const x = c + margin + 0.08, y = r + margin + 0.08, s = 0.84, k = 0.3;
      d += `M${x + k} ${y}h${s - 2 * k}q${k} 0 ${k} ${k}v${s - 2 * k}q0 ${k} -${k} ${k}h-${s - 2 * k}q-${k} 0 -${k} -${k}v-${s - 2 * k}q0 -${k} ${k} -${k}z`;
    }
  }
  const finder = (r, c) => {
    const x = c + margin, y = r + margin;
    return (
      <g>
        <rect x={x + 0.5} y={y + 0.5} width="6" height="6" rx="1.8" fill="none" stroke={accent || fg} stroke-width="1" />
        <rect x={x + 2} y={y + 2} width="3" height="3" rx="0.9" fill={accent || fg} />
      </g>
    );
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${total} ${total}`} role="img" aria-label={label || 'QR code'} shape-rendering="geometricPrecision">
      <rect width={total} height={total} rx={total * 0.06} fill={bg} />
      <path d={d} fill={fg} />
      {finder(0, 0)}
      {finder(0, n - 7)}
      {finder(n - 7, 0)}
    </svg>
  );
}

export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function timeAgo(ts, now = Date.now()) {
  if (!ts) return '';
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const hr = Math.round(m / 60);
  if (hr < 24) return `${hr} h ago`;
  const d = Math.round(hr / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function timeLeft(endsAt, now = Date.now()) {
  if (!endsAt) return '';
  const ms = endsAt - now;
  if (ms <= 0) return 'Ended';
  const hrs = ms / 3600000;
  if (hrs < 1) return `${Math.max(1, Math.round(ms / 60000))} min left`;
  if (hrs < 24) return `${Math.round(hrs)} h left`;
  const d = Math.round(hrs / 24);
  return d === 1 ? '1 day left' : `${d} days left`;
}

export const fmt = (n) => (n == null ? '–' : Math.round(n).toLocaleString('en-US'));

export function pct(v) {
  return Math.round((v || 0) * 100) + '%';
}

export function dayLabel(ts) {
  return new Date(ts).toLocaleDateString('en-GB', { weekday: 'short' });
}

export function dateShort(ts) {
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// Animated number that counts toward its value.
export function CountUp({ value, duration = 900 }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const b = value;
    let raf;
    const step = (t) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (b - a) * e));
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = b;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span>{fmt(shown)}</span>;
}

// Confetti burst on a full-screen canvas; resolves itself after the pieces fall.
export function burstConfetti(colors = ['#C6F432', '#8B7CFF', '#FF7A50', '#2FD5B0', '#FFC94D', '#FFFFFF']) {
  if (typeof document === 'undefined') return;
  const c = document.createElement('canvas');
  c.className = 'confetti-canvas';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = window.innerWidth * dpr;
  c.height = window.innerHeight * dpr;
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const W = window.innerWidth, H = window.innerHeight;
  const pieces = Array.from({ length: 140 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * 80,
    y: H * 0.38,
    vx: (Math.random() - 0.5) * 13,
    vy: -6 - Math.random() * 10,
    r: 4 + Math.random() * 5,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    color: colors[Math.floor(Math.random() * colors.length)],
    shape: Math.random() < 0.5 ? 'rect' : 'circle',
  }));
  const start = performance.now();
  const tick = (t) => {
    ctx.clearRect(0, 0, W, H);
    for (const p of pieces) {
      p.vy += 0.32;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') ctx.fillRect(-p.r, -p.r / 2.5, p.r * 2, p.r / 1.25);
      else { ctx.beginPath(); ctx.arc(0, 0, p.r / 2, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    if (t - start < 3200) requestAnimationFrame(tick);
    else c.remove();
  };
  requestAnimationFrame(tick);
}
