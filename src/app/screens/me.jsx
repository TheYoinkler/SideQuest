import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Icon, Avatar, fmt, timeAgo } from '../../shared/ui.jsx';
import { BADGES, CATEGORIES } from '../../core/model.js';
import { native } from '../native.js';
import { CAT } from './home.jsx';

export function Me({ app, data }) {
  const u = data.user;
  const lv = u.level;
  const earned = new Set(u.badges.map((b) => b.id));
  const total = Math.max(1, u.stats.byCat.mind + u.stats.byCat.body + u.stats.byCat.explore);
  const unread = data.inbox.filter((n) => !n.read).length;
  return (
    <div>
      <div class="me-head">
        <Avatar user={u} size={96} ring />
        <h2>{u.name}</h2>
        <div class="muted">{[u.className, u.school].filter(Boolean).join(' · ')}</div>
      </div>
      <div class="levelcard">
        <div class="lv"><small>LEVEL</small><span>{lv.level}</span></div>
        <div class="info">
          <b>{lv.title}</b>
          <div class="xpbar"><i style={{ width: Math.round(lv.progress * 100) + '%' }} /></div>
          <div class="faint" style={{ fontSize: 12.5 }}>{fmt(lv.xp)} XP total · {fmt(lv.next - lv.xp)} to level {lv.level + 1}</div>
        </div>
      </div>
      <div class="statgrid">
        <div class="stat"><div class="v">{fmt(u.stats.completed)}</div><div class="l"><Icon name="circle-check" size={14} />Quests done</div></div>
        <div class="stat"><div class="v">{fmt(u.stats.streak)}</div><div class="l"><Icon name="flame" size={14} />Day streak</div></div>
        <div class="stat"><div class="v">{fmt(u.stats.steps)}</div><div class="l"><Icon name="footprints" size={14} />Steps counted</div></div>
        <div class="stat"><div class="v">{fmt(u.stats.vouchers)}</div><div class="l"><Icon name="gift" size={14} />Rewards earned</div></div>
      </div>

      <div class="sec-h"><h3>Your balance</h3><small>Mind · Body · Explore</small></div>
      <div class="stack pad" style={{ gap: 12 }}>
        {Object.values(CATEGORIES).map((c) => (
          <div class="catrow">
            <span class="row" style={{ gap: 6 }}><Icon name={c.icon} size={16} style={{ color: CAT[c.id] }} />{c.label}</span>
            <div class="tr"><i style={{ width: (u.stats.byCat[c.id] / total) * 100 + '%', background: CAT[c.id] }} /></div>
            <b class="num">{u.stats.byCat[c.id]}</b>
          </div>
        ))}
      </div>

      <div class="sec-h"><h3>Badges</h3><small>{earned.size} of {BADGES.length}</small></div>
      <div class="badgegrid">
        {BADGES.map((b) => (
          <div class={'bdg' + (earned.has(b.id) ? ' on' : '')} title={b.desc}>
            <span class="bi"><Icon name={earned.has(b.id) ? b.icon : 'lock'} size={24} /></span>
            {b.label}
          </div>
        ))}
      </div>

      <div class="sec-h"><h3>Settings</h3></div>
      <div class="menu">
        <button onClick={() => app.push({ name: 'inbox' })}><span class="mi"><Icon name="bell" size={18} /></span><span style={{ flex: 1 }}>Notifications<span class="sub">{unread ? `${unread} unread` : 'All caught up'}</span></span><Icon name="chevron-right" size={18} /></button>
        <button onClick={() => app.push({ name: 'settings' })}><span class="mi"><Icon name="wifi" size={18} /></span><span style={{ flex: 1 }}>Hub & app<span class="sub">{app.cfg.mode === 'demo' ? 'Demo town (offline)' : data.hub.name}</span></span><Icon name="chevron-right" size={18} /></button>
        <button onClick={() => app.push({ name: 'privacy' })}><span class="mi"><Icon name="shield-check" size={18} /></span><span style={{ flex: 1 }}>Privacy & my data<span class="sub">See or delete what's stored</span></span><Icon name="chevron-right" size={18} /></button>
      </div>
      <div class="center faint" style={{ fontSize: 12, padding: '22px 0 30px' }}>SideQuest {native.isApp ? 'for Android' : 'web'} · prototype 1.0</div>
    </div>
  );
}

export function InboxScreen({ app, data }) {
  useEffect(() => { app.call('markInboxRead').catch(() => {}); }, []);
  return (
    <div class="screen push">
      <div class="topbar">
        <button class="iconbtn" onClick={app.pop} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
        <h1 style={{ fontSize: 22 }}>Notifications</h1>
      </div>
      <div class="scroll">
        <ul class="feed inbox">
          {data.inbox.map((n) => (
            <li onClick={() => n.missionId && app.openMission(n.missionId)}>
              {!n.read ? <span class="unread" /> : <span style={{ width: 8 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block' }}>{n.title}</b>
                <span class="muted" style={{ fontSize: 13.5 }}>{n.body}</span>
              </div>
              <span class="when">{timeAgo(n.at)}</span>
            </li>
          ))}
        </ul>
        {!data.inbox.length ? <div class="empty"><span class="ei"><Icon name="bell" size={28} /></span><h3>Nothing yet</h3><div>New quests and approvals show up here.</div></div> : null}
      </div>
    </div>
  );
}

export function SettingsScreen({ app, data }) {
  const [notif, setNotif] = useState(native.notificationsEnabled());
  const [sensor] = useState(native.hasStepSensor());
  useEffect(() => {
    const off = native.onLifecycle(() => setNotif(native.notificationsEnabled()));
    return off;
  }, []);
  const demo = app.cfg.mode === 'demo';
  const store = demo ? app.demoStore() : null;
  const demoPost = () => {
    const host = ['h-library', 'h-falcons', 'h-school', 'h-gym'][Math.floor(Math.random() * 4)];
    store.createMission({
      title: 'Pop-up: Board Game Afternoon', hostId: host, category: 'explore', verify: 'checkin', xp: 110, rewardId: 'r-cocoa', icon: 'dice-5',
      summary: 'Drop in, learn a new game, check in at the table.', description: 'Saturday 13:00–16:00. Staff teach a new board game every hour. Scan the code on the games table.',
      checkin: { place: 'City Library, games corner', when: 'Saturday 13:00–16:00' },
    });
  };
  return (
    <div class="screen push">
      <div class="topbar">
        <button class="iconbtn" onClick={app.pop} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
        <h1 style={{ fontSize: 22 }}>Hub & app</h1>
      </div>
      <div class="scroll">
        <div class="menu" style={{ marginBottom: 16 }}>
          <button style={{ cursor: 'default' }}>
            <span class="mi"><Icon name={demo ? 'sparkles' : 'landmark'} size={18} /></span>
            <span style={{ flex: 1 }}>{data.hub.name}<span class="sub">{demo ? 'Demo town running on this phone' : app.cfg.base.replace('http://', '')}</span></span>
            <span class="row" style={{ gap: 6, fontSize: 13 }}><span class={'dot ' + (app.status === 'live' ? 'live' : 'warn')} />{app.status === 'live' ? 'Live' : 'Offline'}</span>
          </button>
          <button onClick={() => { native.requestNotifications(); setTimeout(() => setNotif(native.notificationsEnabled()), 1500); }}>
            <span class="mi"><Icon name="bell-ring" size={18} /></span>
            <span style={{ flex: 1 }}>Notifications<span class="sub">{notif ? 'On: new quests and approvals reach you' : 'Off: tap to turn on'}</span></span>
            {notif ? <Icon name="check" size={18} /> : <Icon name="chevron-right" size={18} />}
          </button>
          <button onClick={() => native.startSteps()}>
            <span class="mi"><Icon name="footprints" size={18} /></span>
            <span style={{ flex: 1 }}>Step sensor<span class="sub">{sensor ? 'Available: step missions count automatically' : native.isApp ? 'Not found on this phone' : 'Only in the Android app'}</span></span>
          </button>
        </div>

        {demo ? (
          <div>
            <div class="sec-h"><h3>Demo controls</h3><small>Play the host's part</small></div>
            <div class="menu" style={{ marginBottom: 16 }}>
              <button onClick={demoPost}><span class="mi"><Icon name="megaphone" size={18} /></span><span style={{ flex: 1 }}>Post a new mission<span class="sub">Shows the new-quest notification</span></span></button>
              <button onClick={() => { const v = data.vouchers.find((x) => x.status === 'active'); if (v) store.redeemVoucher(v.code); else app.toast({ title: 'No active vouchers', body: 'Complete a mission with a reward first.' }); }}>
                <span class="mi"><Icon name="ticket" size={18} /></span><span style={{ flex: 1 }}>Redeem my newest voucher<span class="sub">As if a shop scanned it</span></span>
              </button>
              <button onClick={() => { store.resetDemo(); app.toast({ title: 'Demo town reset' }); }}><span class="mi"><Icon name="rotate-ccw" size={18} /></span><span style={{ flex: 1 }}>Reset the demo town</span></button>
            </div>
          </div>
        ) : null}

        <div class="stack pad">
          <button class="btn outline" onClick={app.signOut}><Icon name="log-out" size={20} />{demo ? 'Leave demo and connect to a hub' : 'Switch hub'}</button>
        </div>
        <div style={{ height: 30 }} />
      </div>
    </div>
  );
}

export function PrivacyScreen({ app, data }) {
  const [confirm, setConfirm] = useState(false);
  const u = data.user;
  const del = async () => {
    try {
      await app.call('deleteMe');
      app.toast({ title: 'Account deleted', body: 'Everything about you was removed from the hub.' });
      app.signOut();
    } catch (e) { /* toast shown */ }
  };
  return (
    <div class="screen push">
      <div class="topbar">
        <button class="iconbtn" onClick={app.pop} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
        <h1 style={{ fontSize: 22 }}>Privacy & my data</h1>
      </div>
      <div class="scroll pad">
        <p class="muted" style={{ marginTop: 0 }}>Your data lives on your town's hub ({data.hub.name}), not in the cloud. Here's all of it:</p>
        <div class="menu" style={{ margin: '0 0 16px' }}>
          {[['user', 'First name', u.name], ['cake', 'Age', u.age], ['graduation-cap', 'School and class', [u.school, u.className].filter(Boolean).join(' · ')], ['shield-check', 'Parental consent', u.consent.required ? (u.consent.status === 'approved' ? 'Approved' : 'Waiting for ' + u.consent.parentEmail) : 'Not needed (13 or older)'], ['activity', 'Mission progress', `${u.stats.completed} completed, ${fmt(u.xp)} XP`], ['camera', 'Photos you sent', 'Only visible to the host who checks them']].map(([ic, k, v]) => (
            <button style={{ cursor: 'default' }}><span class="mi"><Icon name={ic} size={18} /></span><span style={{ flex: 1 }}>{k}<span class="sub">{v}</span></span></button>
          ))}
        </div>
        <div class="banner info" style={{ margin: '0 0 16px' }}><Icon name="eye-off" size={20} /><div><b>Never shared or sold</b>Classmates only see your first name, class and XP on the leaderboard.</div></div>
        {confirm ? (
          <div class="stack">
            <div class="notice bad"><Icon name="triangle-exclamation-point" size={20} /><div><b>Delete everything?</b>Your XP, badges, vouchers and photos are removed for good.</div></div>
            <button class="btn danger" onClick={del}><Icon name="trash" size={20} />Yes, delete my account</button>
            <button class="btn ghost" onClick={() => setConfirm(false)}>Cancel</button>
          </div>
        ) : (
          <button class="btn danger" onClick={() => setConfirm(true)}><Icon name="trash" size={20} />Delete my account</button>
        )}
        <div style={{ height: 30 }} />
      </div>
    </div>
  );
}
