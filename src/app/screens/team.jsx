import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Icon, Avatar, fmt, timeAgo, useNow } from '../../shared/ui.jsx';
import { STEP_LENGTH_M } from '../../core/model.js';
import { CAT } from './home.jsx';

function feedLine(f) {
  const who = f.user ? <b>{f.user.name}{f.user.className ? ` (${f.user.className})` : ''}</b> : <b>Someone</b>;
  const m = f.mission ? <b>{f.mission.title}</b> : null;
  switch (f.kind) {
    case 'complete': return <span>{who} completed {m}</span>;
    case 'team': return <span>{who} added {fmt(f.steps)} steps to the team quest</span>;
    case 'publish': return <span><b>{f.host ? f.host.name : 'A host'}</b> posted {m}</span>;
    case 'levelup': return <span>{who} reached level {f.level}</span>;
    case 'redeem': return <span>{who} grabbed a {f.reward ? f.reward.title.toLowerCase() : 'reward'}</span>;
    default: return <span>{who}</span>;
  }
}
const FEED_IC = { complete: ['circle-check', 'var(--lime)'], team: ['footprints', CAT.body], publish: ['megaphone', CAT.mind], levelup: ['trending-up', 'var(--gold)'], redeem: ['ticket', '#FF6FA8'] };

export function Team({ app, data }) {
  const [tab, setTab] = useState('week');
  const now = useNow(30000);
  const me = data.user.id;
  const rows = tab === 'week' ? data.leaderboard.week : data.leaderboard.classmates;
  const top = rows.slice(0, 3);
  const rest = rows.slice(3, 20);
  const myRow = data.leaderboard.me;
  const team = data.missions.find((m) => m.team && m.status === 'live');
  const podiumOrder = [top[1], top[0], top[2]];
  const heights = [96, 128, 76];
  const colors = ['#D4D7E6', '#FFC94D', '#E6A16C'];

  return (
    <div>
      <div class="topbar"><h1>Team</h1></div>
      {team ? (
        <div class="pad" style={{ marginBottom: 6 }}>
          <button class="team-card" style={{ border: 0, textAlign: 'left' }} onClick={() => app.openMission(team.id)}>
            <span class="pat"><Icon name="users" size={150} stroke={1.5} /></span>
            <span class="chip dark"><Icon name="footprints" size={13} />{team.team.completedAt ? 'Goal reached!' : `${team.team.contributors} people walking`}</span>
            <h3>{team.title.replace(/^Team Quest:\s*/i, '')}</h3>
            <div class="row" style={{ alignItems: 'baseline', gap: 6 }}>
              <span class="big">{fmt(team.team.km)} km</span>
              <span style={{ fontWeight: 600, opacity: 0.7 }}>of {fmt(Math.floor((team.team.goal * STEP_LENGTH_M) / 1000))} km</span>
            </div>
            <div class="tbar"><i style={{ width: Math.min(100, (team.team.total / team.team.goal) * 100) + '%' }} /></div>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{team.mine ? `Your steps: ${fmt(team.mine.steps)}` : 'Join the team quest'} →</div>
          </button>
        </div>
      ) : null}

      <div class="sec-h"><h3>Leaderboard</h3><small>XP earned in the last 7 days</small></div>
      <div class="seg">
        <button class={tab === 'week' ? 'on' : ''} onClick={() => setTab('week')}>All of {data.hub.short}</button>
        <button class={tab === 'class' ? 'on' : ''} onClick={() => setTab('class')}>My class{data.user.className ? ' · ' + data.user.className : ''}</button>
      </div>
      {top.length >= 3 ? (
        <div class="podium">
          {podiumOrder.map((r, k) => (
            <div class="p">
              <Avatar user={r} size={k === 1 ? 62 : 50} ring={r.userId === me} />
              <b style={{ fontSize: 14 }}>{r.name}</b>
              <small>{fmt(r.xp7)} XP</small>
              <div class="ped" style={{ height: heights[k], background: colors[k] }}>{r.rank}</div>
            </div>
          ))}
        </div>
      ) : null}
      <ol class="lb" style={{ marginTop: 10 }}>
        {(top.length >= 3 ? rest : rows).map((r) => (
          <li class={r.userId === me ? 'me' : ''}>
            <span class="rk">{r.rank}</span>
            <Avatar user={r} size={36} />
            <div style={{ minWidth: 0 }}><b>{r.userId === me ? 'You' : r.name}</b><div class="faint" style={{ fontSize: 12.5 }}>{r.className} · level {r.level}</div></div>
            <span class="xp">{fmt(r.xp7)}</span>
          </li>
        ))}
        {myRow && myRow.rank > 20 && tab === 'week' ? (
          <li class="me"><span class="rk">{myRow.rank}</span><Avatar user={myRow} size={36} /><b>You</b><span class="xp">{fmt(myRow.xp7)}</span></li>
        ) : null}
      </ol>

      <div class="sec-h"><h3>Happening in {data.hub.short}</h3><small><span class={'dot ' + (app.status === 'live' ? 'live' : 'warn')} /></small></div>
      <ul class="feed">
        {data.feed.slice(0, 14).map((f) => {
          const [ic, col] = FEED_IC[f.kind] || ['activity', 'var(--muted)'];
          return (
            <li>
              <span style={{ color: col }}><Icon name={ic} size={18} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>{feedLine(f)}</span>
              <span class="when">{timeAgo(f.at, now)}</span>
            </li>
          );
        })}
      </ul>
      <div style={{ height: 28 }} />
    </div>
  );
}
