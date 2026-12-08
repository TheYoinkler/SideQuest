import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Icon, Avatar, fmt, timeLeft } from '../../shared/ui.jsx';
import { CATEGORIES, VERIFY } from '../../core/model.js';

export const CAT = { mind: '#8B7CFF', body: '#FF7A50', explore: '#2FD5B0' };

export function statusOf(m) {
  if (!m.mine) return null;
  if (m.mine.status === 'completed') return 'done';
  if (m.mine.status === 'pending') return 'pending';
  return 'active';
}

export function progressOf(m) {
  if (!m.mine) return 0;
  if (m.team) return Math.min(1, m.team.total / m.team.goal);
  if (m.verify === 'steps' && m.steps) return Math.min(1, (m.mine.steps || 0) / m.steps.target);
  if (m.mine.status === 'pending') return 0.85;
  return 0.12;
}

export function MissionCard({ m, onOpen, i = 0 }) {
  const st = statusOf(m);
  const color = CAT[m.category];
  return (
    <button class={'mcard' + (st === 'done' ? ' done' : '') + (st || m.isNew ? ' has-ribbon' : '')} onClick={onOpen} style={{ animationDelay: Math.min(i, 8) * 45 + 'ms' }}>
      <span class="tile" style={{ background: color }}><Icon name={m.icon} size={26} stroke={2.3} /></span>
      <div class="mt">
        <b>{m.title}</b>
        <div class="host">{m.host ? m.host.name : ''} · {timeLeft(m.endsAt)}</div>
        <div class="chips">
          <span class="chip xp"><Icon name="sparkles" size={13} />{m.xp} XP</span>
          {m.reward ? <span class="chip gift"><Icon name="gift" size={13} />{m.reward.title}</span> : null}
          <span class="chip"><Icon name={m.team ? 'users' : VERIFY[m.verify].icon} size={13} />{m.team ? 'Team' : VERIFY[m.verify].short}</span>
        </div>
        {st === 'active' && (m.verify === 'steps' || m.team) ? <div class="mini-bar"><i style={{ width: progressOf(m) * 100 + '%', background: color }} /></div> : null}
      </div>
      <span class="ribbon">
        {st === 'done' ? <span class="chip xp"><Icon name="check" size={13} stroke={3} />Done</span>
          : st === 'pending' ? <span class="chip gift"><Icon name="hourglass" size={13} />Review</span>
          : st === 'active' ? <span class="chip" style={{ background: 'rgba(255,255,255,.1)', color: 'var(--text)' }}>Joined</span>
          : m.isNew ? <span class="chip new">NEW</span> : null}
      </span>
    </button>
  );
}

function greeting() {
  const hr = new Date().getHours();
  return hr < 5 ? 'Still up' : hr < 12 ? 'Good morning' : hr < 18 ? 'Hey' : 'Good evening';
}

export function Home({ app, data }) {
  const [filter, setFilter] = useState('all');
  const u = data.user;
  const lv = u.level;
  const unread = data.inbox.filter((n) => !n.read).length;
  const live = data.missions.filter((m) => m.status === 'live');
  const team = live.find((m) => m.team && !m.team.completedAt);
  const inProgress = live.filter((m) => !m.team && m.mine && (m.mine.status === 'active' || m.mine.status === 'pending'));
  const open = live.filter((m) => !m.team && !(m.mine && m.mine.status === 'completed'));
  const done = data.missions.filter((m) => m.mine && m.mine.status === 'completed' && !m.team);
  const list = open
    .filter((m) => filter === 'all' || m.category === filter)
    .sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || a.endsAt - b.endsAt);
  const counts = { all: open.length, mind: 0, body: 0, explore: 0 };
  open.forEach((m) => counts[m.category]++);
  const consentPending = u.consent && u.consent.required && u.consent.status === 'pending';

  return (
    <div>
      <div class="hello">
        <button style={{ border: 0, background: 'none', padding: 0 }} onClick={() => app.setTab('me')} aria-label="Your profile"><Avatar user={u} size={46} /></button>
        <div class="hi">
          <small><span class={'dot ' + (app.status === 'live' ? 'live' : 'warn')} />{data.hub.name}{app.cfg.mode === 'demo' ? ' · demo' : ''}</small>
          <b>{greeting()}, {u.name}</b>
        </div>
        <button class="iconbtn" onClick={() => app.push({ name: 'scan' })} aria-label="Scan a code"><Icon name="scan-line" size={20} /></button>
        <button class="iconbtn" onClick={() => app.push({ name: 'inbox' })} aria-label="Notifications">
          <Icon name="bell" size={20} />
          {unread ? <span class="badge-n">{unread}</span> : null}
        </button>
      </div>

      <div class="levelcard" onClick={() => app.setTab('me')}>
        <div class="lv"><small>LEVEL</small><span>{lv.level}</span></div>
        <div class="info">
          <b>{lv.title}</b>
          <div class="xpbar"><i style={{ width: Math.round(lv.progress * 100) + '%' }} /></div>
          <div class="faint" style={{ fontSize: 12.5 }}>{fmt(lv.into)} / {fmt(lv.span)} XP to level {lv.level + 1}</div>
        </div>
        <div class="streak"><Icon name="flame" size={22} /><span>{u.stats.streak}</span><small>day streak</small></div>
      </div>

      {consentPending ? (
        <div class="banner"><Icon name="hourglass" size={20} /><div><b>Waiting for your parent</b>We asked {u.consent.parentEmail} to approve your account. You can browse missions meanwhile.</div></div>
      ) : null}

      {team ? (
        <div class="hscroll" style={{ marginBottom: 6 }}>
          <button class="team-card" style={{ border: 0, textAlign: 'left' }} onClick={() => app.openMission(team.id)}>
            <span class="pat"><Icon name="footprints" size={150} stroke={1.5} /></span>
            <span class="chip dark"><Icon name="users" size={13} />Team quest · {team.team.contributors} walking</span>
            <h3>{team.title.replace(/^Team Quest:\s*/i, '')}</h3>
            <div class="row" style={{ alignItems: 'baseline', gap: 6 }}>
              <span class="big">{fmt(team.team.km)} km</span>
              <span style={{ fontWeight: 600, opacity: 0.7 }}>of {fmt(Math.floor((team.team.goal * 0.77) / 1000))} km</span>
            </div>
            <div class="tbar"><i style={{ width: progressOf({ ...team, mine: {} }) * 100 + '%' }} /></div>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{team.mine ? `You've added ${fmt(team.mine.steps)} steps` : 'Join and your steps count for everyone'} →</div>
          </button>
        </div>
      ) : null}

      {inProgress.length ? (
        <div>
          <div class="sec-h"><h3>In progress</h3><small>{inProgress.length}</small></div>
          <div class="hscroll">
            {inProgress.map((m) => (
              <button class="prog-card" style={{ color: 'inherit', textAlign: 'left' }} onClick={() => app.openMission(m.id)}>
                <div class="row"><span class="tile" style={{ width: 34, height: 34, borderRadius: 11, background: CAT[m.category], color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={m.icon} size={18} stroke={2.4} /></span>
                  <span class="faint" style={{ fontSize: 12.5 }}>{m.mine.status === 'pending' ? 'Waiting for review' : VERIFY[m.verify].short}</span></div>
                <b>{m.title}</b>
                {m.verify === 'steps' ? (
                  <div><div class="xpbar" style={{ margin: 0 }}><i style={{ width: progressOf(m) * 100 + '%', background: CAT[m.category] }} /></div><div class="faint" style={{ fontSize: 12, marginTop: 4 }}>{fmt(m.mine.steps)} / {fmt(m.steps.target)} steps</div></div>
                ) : <div class="faint" style={{ fontSize: 12.5 }}>{m.mine.status === 'pending' ? 'The host will check your photo' : 'Tap to continue'}</div>}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div class="sec-h"><h3>Quests near you</h3><small>{open.length} open</small></div>
      <div class="filters">
        {[['all', 'All', 'layout-grid'], ...Object.values(CATEGORIES).map((c) => [c.id, c.label, c.icon])].map(([id, label, icon]) => (
          <button class={filter === id ? 'on' : ''} onClick={() => setFilter(id)}><Icon name={icon} size={16} />{label}<span class="n">{counts[id]}</span></button>
        ))}
      </div>
      <div style={{ height: 12 }} />
      <div class="mlist">
        {list.map((m, i) => <MissionCard key={m.id} m={m} i={i} onOpen={() => app.openMission(m.id)} />)}
        {!list.length ? <div class="empty"><span class="ei"><Icon name="compass" size={28} /></span><h3>All done here</h3><div>New quests appear the moment a host posts them.</div></div> : null}
      </div>

      {done.length ? (
        <div>
          <div class="sec-h"><h3>Completed</h3><small>{done.length}</small></div>
          <div class="mlist">{done.map((m, i) => <MissionCard key={m.id} m={m} i={i} onOpen={() => app.openMission(m.id)} />)}</div>
        </div>
      ) : null}
      <div style={{ height: 28 }} />
    </div>
  );
}
