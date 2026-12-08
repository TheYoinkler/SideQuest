import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, Avatar, HostMark, timeAgo, fmt, dayLabel, dateShort } from '../shared/ui.jsx';
import { CATEGORIES, VERIFY } from '../core/model.js';

export const CAT_COLORS = { mind: '#7C6CF6', body: '#F26A3D', explore: '#12B391' };
export const CAT_BRIGHT = { mind: '#8B7CFF', body: '#FF7A50', explore: '#2FD5B0' };

export function Btn({ kind = '', icon, children, small, onClick, disabled, title, type = 'button', iconOnly }) {
  const cls = ['btn', kind, small ? 'small' : '', iconOnly ? 'icon' : ''].filter(Boolean).join(' ');
  return (
    <button type={type} class={cls} onClick={onClick} disabled={disabled} title={title}>
      {icon ? <Icon name={icon} size={small ? 15 : 17} /> : null}
      {children}
    </button>
  );
}

export function CatChip({ category }) {
  const c = CATEGORIES[category];
  if (!c) return null;
  return <span class={'chip ' + category}><Icon name={c.icon} size={13} />{c.label}</span>;
}

export function VerifyChip({ verify, team }) {
  const v = VERIFY[verify];
  if (!v) return null;
  return <span class="chip"><Icon name={team ? 'users' : v.icon} size={13} />{team ? 'Team steps' : v.short}</span>;
}

export function StatusChip({ status }) {
  const label = { live: 'Live', draft: 'Draft', ended: 'Ended', pending: 'Pending' }[status] || status;
  return <span class={'chip ' + status}>{status === 'live' ? <span class="dot live" style={{ width: 6, height: 6 }} /> : null}{label}</span>;
}

export function Tile({ category, icon, size = 40 }) {
  const color = CAT_BRIGHT[category] || '#C6F432';
  return (
    <span class="tile" style={{ width: size, height: size, background: color, color: '#0D0E17', borderRadius: Math.round(size * 0.3) }}>
      <Icon name={icon || (CATEGORIES[category] || {}).icon || 'star'} size={Math.round(size * 0.5)} stroke={2.2} />
    </span>
  );
}

export function Bar({ value, color, height = 8 }) {
  return (
    <div class="bar" style={{ height }}>
      <i style={{ width: Math.max(0, Math.min(1, value || 0)) * 100 + '%', background: color || 'var(--ink)' }} />
    </div>
  );
}

export function Delta({ now, prev }) {
  if (!prev && !now) return <span class="delta flat">no change</span>;
  if (!prev) return <span class="delta up"><Icon name="trending-up" size={14} />new this week</span>;
  const d = Math.round(((now - prev) / prev) * 100);
  if (d === 0) return <span class="delta flat">same as last week</span>;
  return (
    <span class={'delta ' + (d > 0 ? 'up' : 'down')}>
      <Icon name={d > 0 ? 'trending-up' : 'trending-down'} size={14} />
      {d > 0 ? '+' : ''}{d}% vs last week
    </span>
  );
}

export function Kpi({ icon, label, value, prev, accent, foot }) {
  return (
    <div class={'card kpi' + (accent ? ' accent' : '')}>
      <div class="label"><Icon name={icon} size={16} />{label}</div>
      <div class="v">{fmt(value)}</div>
      {prev !== undefined ? <Delta now={value} prev={prev} /> : foot ? <span class="small faint">{foot}</span> : null}
    </div>
  );
}

// 14-day stacked bar chart of completions per category.
export function StackedBars({ data, height = 220 }) {
  const [tip, setTip] = useState(null);
  const wrap = useRef(null);
  const W = 760, H = height, padL = 30, padB = 28, padT = 10;
  const max = Math.max(4, ...data.map((d) => d.mind + d.body + d.explore));
  const nice = Math.ceil(max / 4) * 4;
  const bw = (W - padL) / data.length;
  const y = (v) => H - padB - (v / nice) * (H - padB - padT);
  const ticks = [0, nice / 4, nice / 2, (3 * nice) / 4, nice];
  return (
    <div ref={wrap} style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Missions completed per day, last 14 days">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="#EEF0F5" />
            <text x={padL - 8} y={y(t) + 4} font-size="11" text-anchor="end" fill="#8A8EA6">{t}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = padL + i * bw + bw * 0.18;
          const w = bw * 0.64;
          let acc = 0;
          const isToday = i === data.length - 1;
          return (
            <g key={d.day}
              onMouseEnter={() => {
                const rect = wrap.current.getBoundingClientRect();
                setTip({ x: ((x + w / 2) / W) * rect.width, y: (y(d.mind + d.body + d.explore) / H) * rect.height, d });
              }}
              onMouseLeave={() => setTip(null)}>
              <rect x={padL + i * bw} y={padT} width={bw} height={H - padB - padT} fill="transparent" />
              {['mind', 'body', 'explore'].map((k) => {
                const v = d[k];
                if (!v) return null;
                const y0 = y(acc + v), y1 = y(acc);
                acc += v;
                return <rect key={k} x={x} y={y0 + 1} width={w} height={Math.max(0, y1 - y0 - 1)} rx="3" fill={CAT_COLORS[k]} opacity={isToday ? 1 : 0.92} />;
              })}
              <text x={x + w / 2} y={H - 9} font-size="11" text-anchor="middle" fill={isToday ? '#12131F' : '#8A8EA6'} font-weight={isToday ? 700 : 400}>
                {isToday ? 'Today' : i % 2 === (data.length - 1) % 2 ? dayLabel(d.day) : ''}
              </text>
            </g>
          );
        })}
      </svg>
      {tip ? (
        <div class="chart-tip" style={{ left: tip.x + 'px', top: tip.y + 'px' }}>
          <b>{dateShort(tip.d.day)}</b> · {tip.d.mind + tip.d.body + tip.d.explore} completed<br />
          <span style={{ color: '#B5A9FF' }}>Mind {tip.d.mind}</span> · <span style={{ color: '#FF9C78' }}>Body {tip.d.body}</span> · <span style={{ color: '#5FE3C3' }}>Explore {tip.d.explore}</span>
        </div>
      ) : null}
    </div>
  );
}

export function Donut({ parts, size = 150, thickness = 22, center }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let off = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Completions by category">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF0F5" stroke-width={thickness} />
      {parts.map((p) => {
        const len = (p.value / total) * c;
        const el = (
          <circle key={p.label} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} stroke-width={thickness}
            stroke-dasharray={`${Math.max(0, len - 2)} ${c}`} stroke-dashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} stroke-linecap="butt" />
        );
        off += len;
        return el;
      })}
      {center ? (
        <g>
          <text x="50%" y="48%" text-anchor="middle" font-family="Space Grotesk" font-size="28" font-weight="700" fill="#12131F">{center[0]}</text>
          <text x="50%" y="63%" text-anchor="middle" font-size="11.5" fill="#8A8EA6">{center[1]}</text>
        </g>
      ) : null}
    </svg>
  );
}

const FEED_STYLE = {
  complete: ['circle-check', '#E3F8EC', '#0E7A4F'],
  join: ['log-in', '#E6EEFF', '#2F5BD3'],
  submit: ['camera', '#FFF4DB', '#9A5B00'],
  approve: ['badge-check', '#E3F8EC', '#0E7A4F'],
  redeem: ['ticket', '#FFE6F2', '#B4236B'],
  publish: ['megaphone', '#EEEBFF', '#5341D9'],
  levelup: ['trending-up', '#EEFBC9', '#4D6400'],
  team: ['footprints', '#FFECE4', '#BE4416'],
  teamdone: ['party-popper', '#EEFBC9', '#4D6400'],
  signup: ['user-plus', '#E6EEFF', '#2F5BD3'],
};

export function feedSentence(f) {
  const who = f.user ? <b>{f.user.name}{f.user.className ? <span class="faint" style={{ fontWeight: 500 }}> · {f.user.className}</span> : null}</b> : <b>Someone</b>;
  const m = f.mission ? <b>{f.mission.title}</b> : null;
  switch (f.kind) {
    case 'complete': return <span>{who} completed {m}{f.xp ? <span class="xp">+{f.xp} XP</span> : null}</span>;
    case 'join': return <span>{who} joined {m}</span>;
    case 'submit': return <span>{who} sent photo proof for {m}</span>;
    case 'approve': return <span>{m} approved for {who}</span>;
    case 'redeem': return <span>{who} redeemed <b>{f.reward ? f.reward.title : 'a reward'}</b>{f.reward && f.reward.sponsor ? <span> at {f.reward.sponsor}</span> : null}</span>;
    case 'publish': return <span><b>{f.host ? f.host.name : 'A host'}</b> posted {m}</span>;
    case 'levelup': return <span>{who} reached <b>level {f.level}</b></span>;
    case 'team': return <span>{who} added <b>{fmt(f.steps)} steps</b> to {m}</span>;
    case 'teamdone': return <span>Team goal reached: {m}</span>;
    case 'signup': return <span>{who} joined SideQuest</span>;
    default: return <span>{who} · {f.kind}</span>;
  }
}

export function FeedList({ items, now, limit = 12, freshIds }) {
  return (
    <ul class="feed">
      {items.slice(0, limit).map((f) => {
        const [icon, bg, fg] = FEED_STYLE[f.kind] || ['activity', '#F0F1F6', '#5B5F76'];
        return (
          <li key={f.id} class={freshIds && freshIds.has(f.id) ? 'fresh' : ''}>
            <span class="fi" style={{ background: bg, color: fg }}><Icon name={icon} size={16} /></span>
            <div class="ft">{feedSentence(f)}</div>
            <span class="when">{timeAgo(f.at, now)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function useFresh(items) {
  const seen = useRef(null);
  const [fresh, setFresh] = useState(new Set());
  useEffect(() => {
    const ids = items.map((i) => i.id);
    if (seen.current) {
      const nf = ids.filter((id) => !seen.current.has(id));
      if (nf.length) {
        setFresh(new Set(nf));
        const t = setTimeout(() => setFresh(new Set()), 2000);
        seen.current = new Set(ids);
        return () => clearTimeout(t);
      }
    }
    seen.current = new Set(ids);
  }, [items.map((i) => i.id).join(',')]);
  return fresh;
}

export function Drawer({ onClose, children, title, actions }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div>
      <div class="back" onClick={onClose} />
      <aside class="drawer" role="dialog" aria-label={typeof title === 'string' ? title : 'Details'}>
        <div class="dh">
          <div style={{ flex: 1, minWidth: 0 }}>{typeof title === 'string' ? <h3>{title}</h3> : title}</div>
          {actions}
          <Btn kind="ghost" iconOnly icon="x" onClick={onClose} title="Close" />
        </div>
        <div class="db">{children}</div>
      </aside>
    </div>
  );
}

export function Modal({ onClose, title, children, width }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div>
      <div class="back" onClick={onClose} />
      <div class="modal" role="dialog" aria-label={title} style={width ? { width } : null}>
        <div class="mh"><h3 style={{ flex: 1, fontSize: 19 }}>{title}</h3><Btn kind="ghost" small iconOnly icon="x" onClick={onClose} title="Close" /></div>
        <div class="mb">{children}</div>
      </div>
    </div>
  );
}

export function Toasts({ items, onDismiss }) {
  return (
    <div class="toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} class={'toast' + (t.error ? ' err' : '')}>
          <span class="tic"><Icon name={t.icon || (t.error ? 'triangle-exclamation-point' : 'bell')} size={16} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{t.title}</b>
            {t.body ? <span>{t.body}</span> : null}
          </div>
          {t.action ? <div class="act"><button onClick={() => { t.action.run(); onDismiss(t.id); }}>{t.action.label}</button></div> : null}
          <button class="btn ghost small icon" style={{ color: '#8E91AD', height: 24, width: 24 }} onClick={() => onDismiss(t.id)} aria-label="Dismiss"><Icon name="x" size={14} /></button>
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon = 'inbox', title, children }) {
  return (
    <div class="empty">
      <span class="ei"><Icon name={icon} size={26} /></span>
      <h3>{title}</h3>
      <div>{children}</div>
    </div>
  );
}

export function Switch({ on, onChange, label }) {
  return <button type="button" class={'switch' + (on ? ' on' : '')} role="switch" aria-checked={on ? 'true' : 'false'} aria-label={label} onClick={() => onChange(!on)} />;
}

export function UserCell({ user, sub }) {
  if (!user) return <span class="faint">Deleted account</span>;
  return (
    <div class="row" style={{ gap: 10 }}>
      <Avatar user={user} size={32} />
      <div style={{ minWidth: 0 }}>
        <div class="tt">{user.name}</div>
        <div class="tsub">{sub || [user.className, user.school].filter(Boolean).join(' · ')}</div>
      </div>
    </div>
  );
}

export function HostCell({ host }) {
  if (!host) return null;
  return <span class="row" style={{ gap: 8 }}><HostMark host={host} size={22} /><span>{host.name}</span></span>;
}
