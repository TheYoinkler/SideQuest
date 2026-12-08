import { h } from 'preact';
import { Icon, Avatar, fmt, timeLeft } from '../shared/ui.jsx';
import { CATEGORIES } from '../core/model.js';
import { Kpi, StackedBars, Donut, FeedList, useFresh, Btn, Bar, Tile, CAT_COLORS, HostCell } from './parts.jsx';
import { go, PairPanel, desktop } from './common.jsx';

function greeting() {
  const hr = new Date().getHours();
  return hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
}

export function Overview({ hub, now }) {
  const v = hub.view;
  const s = v.stats;
  const fresh = useFresh(v.feed);
  const week = s.byCat;
  const top = v.missions
    .filter((m) => m.status === 'live')
    .slice()
    .sort((a, b) => b.completions7 - a.completions7)
    .slice(0, 5);
  const maxTop = Math.max(1, ...top.map((m) => m.completions7));

  return (
    <div>
      <div class="topbar">
        <div class="titles">
          <h1>{greeting()}</h1>
          <div class="sub">Here's what young people in {v.hub.short} did with SideQuest this week.</div>
        </div>
        <div class="actions">
          <Btn icon="monitor" onClick={() => (desktop && desktop.openWall ? desktop.openWall() : go('wall'))}>Live Wall</Btn>
          <Btn icon="smartphone" onClick={hub.openPair}>Connect a phone</Btn>
          <Btn kind="primary" icon="plus" onClick={() => go('missions/new')}>New mission</Btn>
        </div>
      </div>

      <div class="grid cols-4" style={{ marginBottom: 18 }}>
        <Kpi icon="users" label="Young people active" value={s.active7} prev={s.activePrev7} />
        <Kpi icon="circle-check" label="Missions completed" value={s.completions7} prev={s.completionsPrev7} />
        <Kpi icon="ticket" label="Rewards redeemed" value={s.redeemed7} prev={s.redeemedPrev} />
        <div class="card kpi accent" style={{ cursor: 'pointer' }} onClick={() => go('approvals')}>
          <div class="label"><Icon name="clipboard-check" size={16} />Waiting for review</div>
          <div class="v">{fmt(s.pending)}</div>
          <span class="small" style={{ color: '#A6A9C3' }}>{s.pending ? 'Photo proofs from young people →' : 'All caught up'}</span>
        </div>
      </div>

      <div class="grid cols-3" style={{ marginBottom: 18 }}>
        <div class="card span-2">
          <div class="card-h">
            <h3>Missions completed per day</h3>
            <div class="legend">
              {Object.values(CATEGORIES).map((c) => <span><i style={{ background: CAT_COLORS[c.id] }} />{c.label}</span>)}
            </div>
          </div>
          <StackedBars data={s.daily} />
        </div>
        <div class="card">
          <div class="card-h"><h3>This week by category</h3></div>
          <div class="row" style={{ gap: 18, alignItems: 'center' }}>
            <Donut
              parts={Object.values(CATEGORIES).map((c) => ({ label: c.label, value: week[c.id], color: CAT_COLORS[c.id] }))}
              center={[fmt(s.completions7), 'completed']}
            />
            <div class="stack" style={{ flex: 1, gap: 12 }}>
              {Object.values(CATEGORIES).map((c) => (
                <div>
                  <div class="row small" style={{ justifyContent: 'space-between' }}>
                    <span class="row" style={{ gap: 6 }}><Icon name={c.icon} size={14} style={{ color: CAT_COLORS[c.id] }} /><b>{c.label}</b></span>
                    <span class="muted">{week[c.id]}</span>
                  </div>
                  <div class="small faint">{c.blurb}</div>
                </div>
              ))}
            </div>
          </div>
          <div class="row small muted" style={{ marginTop: 16, gap: 6 }}>
            <Icon name="sparkles" size={14} />{fmt(s.xp7)} XP earned · {fmt(s.issued7)} rewards issued
          </div>
        </div>
      </div>

      <div class="grid cols-3">
        <div class="card" style={{ gridRow: 'span 2' }}>
          <div class="card-h">
            <h3>Live activity</h3>
            <span class="row small faint" style={{ gap: 6 }}><span class={'dot' + (hub.status === 'live' ? ' live' : '')} />{hub.status === 'live' ? 'Live' : 'Reconnecting'}</span>
          </div>
          <FeedList items={v.feed} now={now} limit={11} freshIds={fresh} />
        </div>

        <div class="card">
          <div class="card-h"><h3>Top missions this week</h3><a class="small" href="#/missions">All missions</a></div>
          <div class="stack" style={{ gap: 12 }}>
            {top.map((m) => (
              <div class="row" style={{ cursor: 'pointer' }} onClick={() => go('missions/' + m.id)}>
                <Tile category={m.category} icon={m.icon} size={34} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div class="row" style={{ justifyContent: 'space-between' }}>
                    <span class="tt" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</span>
                    <span class="small muted">{m.completions7}</span>
                  </div>
                  <Bar value={m.completions7 / maxTop} color={CAT_COLORS[m.category]} height={6} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div class="card">
          {s.team ? (
            <div>
              <div class="card-h"><h3>Team quest</h3><span class="chip body"><Icon name="users" size={13} />{s.team.contributors} walking</span></div>
              <div class="tt" style={{ marginBottom: 6 }}>{s.team.title}</div>
              <div class="row" style={{ alignItems: 'baseline', gap: 6, marginBottom: 8 }}>
                <span style={{ fontFamily: 'var(--display)', fontSize: 30, fontWeight: 700 }}>{fmt(s.team.km)}</span>
                <span class="muted">of {fmt(s.team.goalKm)} km</span>
                <span class="spacer" />
                <b>{Math.floor((s.team.total / s.team.goal) * 100)}%</b>
              </div>
              <Bar value={s.team.total / s.team.goal} color="#F26A3D" height={12} />
              <div class="small faint" style={{ marginTop: 8 }}>{fmt(s.team.total)} steps counted by phones</div>
            </div>
          ) : <div class="muted">No team quest running.</div>}
          <div style={{ borderTop: '1px solid var(--line-2)', margin: '16px -20px 12px' }} />
          <div class="card-h" style={{ marginBottom: 8 }}><h3>Leaders this week</h3></div>
          <div class="stack" style={{ gap: 8 }}>
            {v.leaderboard.slice(0, 5).map((r) => (
              <div class="row" style={{ gap: 10 }}>
                <span style={{ width: 18, fontFamily: 'var(--display)', fontWeight: 700, color: r.rank === 1 ? '#D99A00' : 'var(--faint)' }}>{r.rank}</span>
                <Avatar user={r} size={28} />
                <span style={{ flex: 1 }}>{r.name} <span class="faint small">{r.className}</span></span>
                <b class="small">{fmt(r.xp7)} XP</b>
              </div>
            ))}
          </div>
        </div>

        <div class="card span-2">
          <div class="card-h"><h3>Connect a phone</h3><span class="hint">Phones on the same Wi-Fi connect live</span></div>
          <PairPanel network={hub.network} compact />
        </div>
      </div>
    </div>
  );
}
