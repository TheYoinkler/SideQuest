import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, QR, CountUp, burstConfetti, timeAgo, fmt } from '../../shared/ui.jsx';
import { BADGES, CATEGORIES } from '../../core/model.js';
import { native } from '../native.js';

export function Reveal({ app, c, onClose }) {
  const lvl = c.level;
  const leveledUp = lvl.level > c.levelBefore;
  const [bar, setBar] = useState(leveledUp ? 0 : Math.max(0, (lvl.into - c.xp) / lvl.span));
  useEffect(() => {
    burstConfetti();
    const t = setTimeout(() => setBar(lvl.progress), 450);
    return () => clearTimeout(t);
  }, []);
  const badges = BADGES.filter((b) => (c.newBadges || []).includes(b.id));
  const cat = CATEGORIES[c.category] || CATEGORIES.mind;
  return (
    <div class="reveal" role="dialog" aria-label="Mission complete">
      <div class="glow" />
      <div class="content">
        <span class="medal"><Icon name={cat.icon} size={52} stroke={2.2} /></span>
        <span class="chip xp" style={{ marginTop: 6 }}><Icon name="circle-check" size={14} />Quest complete</span>
        <h2 style={{ fontSize: 26, maxWidth: 320 }}>{c.missionTitle}</h2>
        <div class="plus">+<CountUp value={c.xp} duration={1100} /> XP</div>
        {leveledUp ? <span class="levelup"><Icon name="trending-up" size={20} />Level up! You're a {lvl.title}</span> : null}
        <div class="lvl">
          <div class="row" style={{ justifyContent: 'space-between' }}>
            <b style={{ fontFamily: 'var(--display)' }}>Level {lvl.level} · {lvl.title}</b>
            <span class="faint" style={{ fontSize: 13 }}>{fmt(lvl.xp)} XP</span>
          </div>
          <div class="xpbar" style={{ height: 10 }}><i style={{ width: Math.round(bar * 100) + '%' }} /></div>
          <span class="faint" style={{ fontSize: 12.5 }}>{fmt(lvl.next - lvl.xp)} XP to level {lvl.level + 1}</span>
        </div>
        {badges.map((b) => (
          <div class="newbadge">
            <span class="bi"><Icon name={b.icon} size={22} /></span>
            <div><b style={{ fontFamily: 'var(--display)' }}>New badge: {b.label}</b><div class="faint" style={{ fontSize: 13 }}>{b.desc}</div></div>
          </div>
        ))}
        {c.voucher ? (
          <div style={{ width: '100%', animation: 'cardin .5s .9s both' }}>
            <Ticket v={c.voucher} onClick={() => { onClose(); app.push({ name: 'voucher', id: c.voucher.id }); }} />
          </div>
        ) : c.rewardOutOfStock ? (
          <div class="notice wait" style={{ width: '100%', textAlign: 'left' }}><Icon name="gift" size={20} /><div><b>Rewards ran out</b>This one was popular! Your XP still counts.</div></div>
        ) : null}
      </div>
      <div class="cta">
        {c.voucher ? (
          <div class="stack">
            <button class="btn primary" onClick={() => { onClose(); app.push({ name: 'voucher', id: c.voucher.id }); }}><Icon name="ticket" size={20} />Open my reward</button>
            <button class="btn ghost" onClick={onClose}>Later</button>
          </div>
        ) : <button class="btn primary" onClick={onClose}>Continue</button>}
      </div>
    </div>
  );
}

export function Ticket({ v, onClick }) {
  const used = v.status === 'redeemed';
  const sp = (v.reward && v.reward.sponsor) || { name: '', color: '#2A2E4A', icon: 'gift' };
  return (
    <button class={'ticket' + (used ? ' used' : '')} style={{ background: sp.color }} onClick={onClick}>
      <div class="t-top">
        <small><Icon name={sp.icon} size={14} />{sp.name}</small>
        <b>{v.reward ? v.reward.title : 'Reward'}</b>
        {used ? <span class="stamp">USED</span> : null}
      </div>
      <div class="t-bot">
        <Icon name="qr-code" size={18} />
        <span class="code">{v.code}</span>
        <span class="spacer" />
        <span style={{ opacity: 0.85 }}>{used ? 'Redeemed ' + timeAgo(v.redeemedAt) : 'Tap to show'}</span>
      </div>
    </button>
  );
}

export function Wallet({ app, data }) {
  const [tab, setTab] = useState('active');
  const active = data.vouchers.filter((v) => v.status === 'active');
  const used = data.vouchers.filter((v) => v.status !== 'active');
  const list = tab === 'active' ? active : used;
  return (
    <div>
      <div class="topbar"><h1>Wallet</h1><span class="chip gift"><Icon name="gift" size={14} />{data.vouchers.length} earned</span></div>
      <p class="muted pad" style={{ margin: '0 0 14px' }}>Rewards from local sponsors. Show the code at the counter and staff mark it as used.</p>
      <div class="seg">
        <button class={tab === 'active' ? 'on' : ''} onClick={() => setTab('active')}>Ready to use · {active.length}</button>
        <button class={tab === 'used' ? 'on' : ''} onClick={() => setTab('used')}>Used · {used.length}</button>
      </div>
      <div class="stack" style={{ padding: '16px 18px', gap: 14 }}>
        {list.map((v) => <Ticket v={v} onClick={() => app.push({ name: 'voucher', id: v.id })} />)}
        {!list.length ? (
          <div class="empty">
            <span class="ei"><Icon name="ticket" size={28} /></span>
            <h3>{tab === 'active' ? 'No rewards waiting' : 'Nothing used yet'}</h3>
            <div>{tab === 'active' ? 'Missions with a gift icon earn real rewards from local businesses.' : 'Redeemed rewards show up here.'}</div>
            {tab === 'active' ? <button class="btn small primary" onClick={() => app.setTab('home')}>Find a quest</button> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function VoucherScreen({ app, v }) {
  const prev = useRef(v ? v.status : null);
  const [justUsed, setJustUsed] = useState(false);
  useEffect(() => {
    if (!v) return;
    if (prev.current === 'active' && v.status === 'redeemed') {
      setJustUsed(true);
      burstConfetti();
      native.vibrate([0, 60, 80, 60]);
    }
    prev.current = v.status;
  }, [v && v.status]);
  if (!v) return null;
  const used = v.status === 'redeemed';
  const sp = (v.reward && v.reward.sponsor) || { name: '', color: '#2A2E4A', icon: 'gift' };
  return (
    <div class="screen push" style={{ background: sp.color }}>
      <div class="topbar" style={{ color: '#fff' }}>
        <button class="iconbtn" style={{ background: 'rgba(0,0,0,.2)' }} onClick={app.pop} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
        <b style={{ fontFamily: 'var(--display)', fontSize: 18, flex: 1 }}>{sp.name}</b>
      </div>
      <div class="scroll pad" style={{ color: '#fff' }}>
        <div class="center" style={{ padding: '6px 0 18px' }}>
          <h1 style={{ fontSize: 32, color: '#fff' }}>{v.reward ? v.reward.title : 'Reward'}</h1>
          <div style={{ opacity: 0.85, marginTop: 8 }}>{v.reward ? v.reward.detail : ''}</div>
        </div>
        <div class="center">
          <div class="qrwrap" style={{ opacity: used ? 0.35 : 1, transition: 'opacity .4s' }}>
            <QR text={'SQ1:VOUCHER:' + v.code} size={232} label={'Voucher code ' + v.code} />
          </div>
          <div style={{ fontFamily: 'ui-monospace, Roboto Mono, monospace', fontSize: 24, fontWeight: 700, letterSpacing: '0.1em', marginTop: 16 }}>{v.code}</div>
          {used ? (
            <div style={{ marginTop: 18 }}>
              <span class="stamp big">{justUsed ? 'REDEEMED!' : 'REDEEMED'}</span>
              <div style={{ marginTop: 14, opacity: 0.9 }}>Used {timeAgo(v.redeemedAt)}. Enjoy!</div>
            </div>
          ) : (
            <div style={{ marginTop: 16, opacity: 0.92 }}>Show this screen at {sp.name}. Staff scan or type the code.</div>
          )}
        </div>
        <div class="box" style={{ marginTop: 26, background: 'rgba(0,0,0,.18)', border: 0, color: '#fff' }}>
          <span class="bi" style={{ background: 'rgba(255,255,255,.16)', color: '#fff' }}><Icon name="trophy" size={20} /></span>
          <div><b>Earned for “{v.missionTitle}”</b><span class="bt" style={{ color: 'rgba(255,255,255,.8)' }}>Issued {timeAgo(v.issuedAt)} · one use only</span></div>
        </div>
        <div style={{ height: 30 }} />
      </div>
    </div>
  );
}
