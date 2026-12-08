import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Icon, Avatar, HostMark, timeAgo, fmt } from '../shared/ui.jsx';
import { BADGES, CATEGORIES, HOST_TYPES } from '../core/model.js';
import { Btn, Bar, Drawer, Empty, FeedList, CAT_COLORS } from './parts.jsx';
import { go } from './common.jsx';

function ConsentChip({ u, onApprove }) {
  const c = u.consent || {};
  if (c.status === 'pending') {
    return (
      <span class="row" style={{ gap: 6 }}>
        <span class="chip pending"><Icon name="hourglass" size={13} />Parent pending</span>
        {onApprove ? <Btn small kind="dark" onClick={(e) => { e.stopPropagation(); onApprove(); }}>Approve</Btn> : null}
      </span>
    );
  }
  if (c.status === 'approved') return <span class="chip live"><Icon name="shield-check" size={13} />Parent approved</span>;
  return <span class="chip">Not needed (13+)</span>;
}

export function People({ hub, now, openId }) {
  const v = hub.view;
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const approve = (u) => hub.call('approveConsent', u.id).then(() => hub.toast({ title: 'Consent recorded', body: `${u.name} can now join missions.`, icon: 'shield-check' }));
  const lists = {
    all: v.users,
    real: v.users.filter((u) => !u.sim),
    consent: v.users.filter((u) => u.consent && u.consent.status === 'pending'),
    sim: v.users.filter((u) => u.sim),
  };
  const rows = lists[tab]
    .filter((u) => !q || (u.name + ' ' + u.className + ' ' + u.school).toLowerCase().includes(q.toLowerCase()))
    .slice()
    .sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0) || (a.sim ? 1 : 0) - (b.sim ? 1 : 0) || b.xp7 - a.xp7);
  const open = openId ? v.users.find((u) => u.id === openId) : null;

  return (
    <div>
      <div class="topbar">
        <div class="titles">
          <h1>Young people</h1>
          <div class="sub">Accounts on this hub. Only first name, age, school and class are stored, and only on this computer.</div>
        </div>
      </div>
      <div class="row" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <div class="tabs">
          {[['all', 'Everyone'], ['real', 'Real phones'], ['consent', 'Consent pending'], ['sim', 'Simulated']].map(([id, label]) => (
            <button class={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}<span class="n">{lists[id].length}</span></button>
          ))}
        </div>
        <span class="spacer" />
        <div style={{ position: 'relative', width: 260 }}>
          <span style={{ position: 'absolute', left: 12, top: 11, color: 'var(--faint)' }}><Icon name="search" size={17} /></span>
          <input class="input" style={{ paddingLeft: 38 }} placeholder="Search name or class" value={q} onInput={(e) => setQ(e.target.value)} aria-label="Search people" />
        </div>
      </div>
      <div class="card flush">
        {rows.length ? (
          <table class="table">
            <thead><tr><th>Name</th><th>Level</th><th class="num">XP this week</th><th class="num">Missions</th><th>Last active</th><th>Device</th><th>Parental consent</th></tr></thead>
            <tbody>
              {rows.map((u) => (
                <tr onClick={() => go('people/' + u.id)}>
                  <td>
                    <div class="row" style={{ gap: 10 }}>
                      <Avatar user={u} size={34} />
                      <div><div class="tt">{u.name} <span class="faint small" style={{ fontWeight: 500 }}>{u.age}</span></div><div class="tsub">{u.className} · {u.school}</div></div>
                    </div>
                  </td>
                  <td><span class="chip lime">Lv {u.level.level} · {u.level.title}</span></td>
                  <td class="num">{fmt(u.xp7)}</td>
                  <td class="num">{fmt(u.stats.completed)}</td>
                  <td class="small muted">{timeAgo(u.lastActive, now)}</td>
                  <td class="small"><span class="row" style={{ gap: 6 }}><span class={'dot' + (u.online ? ' live' : '')} />{u.sim ? 'Simulated' : u.device}</span></td>
                  <td><ConsentChip u={u} onApprove={() => approve(u)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty icon="users" title={tab === 'real' ? 'No phones yet' : 'Nobody here'}>
            {tab === 'real' ? <span>Connect a phone with the SideQuest app. <a href="javascript:void 0" onClick={hub.openPair}>Show pairing code</a></span> : 'Try another filter.'}
          </Empty>
        )}
      </div>
      {open ? <PersonDrawer hub={hub} u={open} now={now} onApprove={() => approve(open)} onClose={() => go('people')} /> : null}
    </div>
  );
}

function PersonDrawer({ hub, u, now, onApprove, onClose }) {
  const v = hub.view;
  const feed = v.feed.filter((f) => f.user && f.user.id === u.id);
  const total = Math.max(1, u.stats.byCat.mind + u.stats.byCat.body + u.stats.byCat.explore);
  return (
    <Drawer onClose={onClose} title={<div class="row"><Avatar user={u} size={40} ring={u.online} /><div><h3>{u.name}, {u.age}</h3><div class="small faint">{u.className} · {u.school}</div></div></div>}>
      <div class="stat-row">
        <div class="stat"><div class="v">{u.level.level}</div><div class="l">{u.level.title}</div></div>
        <div class="stat"><div class="v">{fmt(u.xp)}</div><div class="l">Total XP</div></div>
        <div class="stat"><div class="v">{fmt(u.stats.completed)}</div><div class="l">Missions done</div></div>
        <div class="stat"><div class="v">{u.stats.streak}</div><div class="l">Day streak</div></div>
      </div>
      <div class="card" style={{ boxShadow: 'none' }}>
        <div class="card-h"><h3>Balance across categories</h3></div>
        <div class="catbars">
          {Object.values(CATEGORIES).map((c) => (
            <div class="r"><span class="row" style={{ gap: 6 }}><Icon name={c.icon} size={14} style={{ color: CAT_COLORS[c.id] }} />{c.label}</span><Bar value={u.stats.byCat[c.id] / total} color={CAT_COLORS[c.id]} /><b class="small">{u.stats.byCat[c.id]}</b></div>
          ))}
        </div>
      </div>
      <div>
        <div class="lbl" style={{ marginBottom: 8 }}>Badges</div>
        <div class="badges">
          {BADGES.map((b) => <span class={'badge' + (u.badges.includes(b.id) ? ' on' : '')} title={b.desc}><Icon name={u.badges.includes(b.id) ? b.icon : 'lock'} size={14} />{b.label}</span>)}
        </div>
      </div>
      <div class="card" style={{ boxShadow: 'none' }}>
        <div class="card-h"><h3>Account</h3></div>
        <div class="stack small">
          <div class="row"><span class="faint" style={{ width: 120 }}>Device</span>{u.sim ? 'Simulated student (demo data)' : u.device}{u.online ? <span class="chip live">Online now</span> : null}</div>
          <div class="row"><span class="faint" style={{ width: 120 }}>Joined</span>{timeAgo(u.createdAt, now)}</div>
          <div class="row"><span class="faint" style={{ width: 120 }}>Parental consent</span><ConsentChip u={u} onApprove={onApprove} /></div>
          {u.consent && u.consent.parentEmail ? <div class="row"><span class="faint" style={{ width: 120 }}>Parent contact</span>{u.consent.parentEmail}</div> : null}
        </div>
        {u.consent && u.consent.status === 'pending' ? <div class="small muted" style={{ marginTop: 10 }}>In a real rollout the parent approves through a link sent to their email or BankID. Here you approve on their behalf to demo the flow.</div> : null}
      </div>
      <div>
        <div class="lbl" style={{ marginBottom: 4 }}>Recent activity</div>
        {feed.length ? <FeedList items={feed} now={now} limit={10} /> : <div class="small muted">No recent activity.</div>}
      </div>
    </Drawer>
  );
}

export function Partners({ hub }) {
  const v = hub.view;
  return (
    <div>
      <div class="topbar">
        <div class="titles">
          <h1>Partners</h1>
          <div class="sub">Organisations that post missions or sponsor rewards. Together they share one goal: healthier, better-reading young people.</div>
        </div>
      </div>
      <div class="grid cols-3">
        {v.hosts.map((x) => (
          <div class="card partner">
            <div class="head">
              <HostMark host={x} size={46} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b style={{ fontSize: 16 }}>{x.name}</b>
                <div class="small faint">{(HOST_TYPES[x.type] || {}).label}{x.role === 'operator' ? ' · Hub operator' : x.role === 'sponsor' ? ' · Reward sponsor' : ''}</div>
              </div>
            </div>
            <div class="nums">
              <div class="stat"><div class="v">{x.live}</div><div class="l">Live missions</div></div>
              <div class="stat"><div class="v">{fmt(x.completions)}</div><div class="l">Completions</div></div>
              <div class="stat"><div class="v">{fmt(x.issued)}</div><div class="l">Vouchers</div></div>
            </div>
            <div class="small muted">
              {x.rewards ? `${x.rewards} reward${x.rewards === 1 ? '' : 's'} sponsored · ${fmt(x.redeemed)} redeemed in store` : x.missions ? `${x.missions} missions posted in total` : 'No missions yet'}
            </div>
            {x.type !== 'business' ? <div><Btn small icon="plus" onClick={() => go('missions/new/' + x.id)}>Post a mission as {x.name.split(' ')[0]}</Btn></div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
