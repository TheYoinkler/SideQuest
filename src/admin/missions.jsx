import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Icon, Avatar, QR, fmt, pct, timeAgo, timeLeft, dateShort } from '../shared/ui.jsx';
import { CATEGORIES, VERIFY } from '../core/model.js';
import { Btn, CatChip, VerifyChip, StatusChip, Tile, Bar, Drawer, Modal, Empty, HostCell, CAT_BRIGHT, CAT_COLORS } from './parts.jsx';
import { go } from './common.jsx';

export function Missions({ hub, now, openId }) {
  const v = hub.view;
  const [tab, setTab] = useState('live');
  const [q, setQ] = useState('');
  const counts = {
    live: v.missions.filter((m) => m.status === 'live').length,
    draft: v.missions.filter((m) => m.status === 'draft').length,
    ended: v.missions.filter((m) => m.status === 'ended').length,
  };
  const list = v.missions
    .filter((m) => tab === 'all' || m.status === tab)
    .filter((m) => !q || (m.title + ' ' + (m.host ? m.host.name : '')).toLowerCase().includes(q.toLowerCase()));
  const open = openId ? v.missions.find((m) => m.id === openId) : null;

  return (
    <div>
      <div class="topbar">
        <div class="titles">
          <h1>Missions</h1>
          <div class="sub">Everything hosts have posted. Live missions show up on phones instantly.</div>
        </div>
        <div class="actions">
          <Btn kind="primary" icon="plus" onClick={() => go('missions/new')}>New mission</Btn>
        </div>
      </div>
      <div class="row" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <div class="tabs" role="tablist">
          {[['live', 'Live'], ['draft', 'Drafts'], ['ended', 'Ended'], ['all', 'All']].map(([id, label]) => (
            <button class={tab === id ? 'on' : ''} onClick={() => setTab(id)} role="tab" aria-selected={tab === id}>
              {label}{id !== 'all' ? <span class="n">{counts[id]}</span> : null}
            </button>
          ))}
        </div>
        <span class="spacer" />
        <div style={{ position: 'relative', width: 280 }}>
          <span style={{ position: 'absolute', left: 12, top: 11, color: 'var(--faint)' }}><Icon name="search" size={17} /></span>
          <input class="input" style={{ paddingLeft: 38 }} placeholder="Search missions or hosts" value={q} onInput={(e) => setQ(e.target.value)} aria-label="Search missions" />
        </div>
      </div>
      <div class="card flush">
        {list.length ? (
          <table class="table">
            <thead>
              <tr><th>Mission</th><th>Verified by</th><th class="num">Joined</th><th style={{ width: 170 }}>Completed</th><th>Reward</th><th>Ends</th><th>Status</th></tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr onClick={() => go('missions/' + m.id)}>
                  <td>
                    <div class="row" style={{ gap: 12 }}>
                      <Tile category={m.category} icon={m.icon} />
                      <div style={{ minWidth: 0 }}>
                        <div class="tt">{m.title}</div>
                        <div class="tsub">{m.host ? m.host.name : ''} · {CATEGORIES[m.category].label} · {m.xp} XP</div>
                      </div>
                    </div>
                  </td>
                  <td><VerifyChip verify={m.verify} team={!!m.team} /></td>
                  <td class="num">{fmt(m.counts.joined)}</td>
                  <td>
                    {m.team ? (
                      <div>
                        <div class="small"><b>{Math.floor((m.teamTotal / m.team.goal) * 100)}%</b> <span class="faint">of team goal</span></div>
                        <Bar value={m.teamTotal / m.team.goal} color={CAT_COLORS[m.category]} height={6} />
                      </div>
                    ) : (
                      <div>
                        <div class="small"><b>{fmt(m.counts.completed)}</b> <span class="faint">· {pct(m.rate)}</span>{m.counts.pending ? <span class="chip pending" style={{ marginLeft: 6, height: 20 }}>{m.counts.pending} to review</span> : null}</div>
                        <Bar value={m.rate} color={CAT_COLORS[m.category]} height={6} />
                      </div>
                    )}
                  </td>
                  <td>{m.reward ? <span class="small">{m.reward.title}</span> : <span class="faint small">XP only</span>}</td>
                  <td class="small">{m.status === 'live' ? timeLeft(m.endsAt, now) : dateShort(m.endsAt)}</td>
                  <td><StatusChip status={m.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty icon="flag" title={q ? 'No missions match' : 'Nothing here yet'}>
            {q ? 'Try another search.' : <span>Create a mission and it appears on every connected phone.</span>}
          </Empty>
        )}
      </div>
      {open ? <MissionDrawer hub={hub} m={open} now={now} onClose={() => go('missions')} /> : null}
    </div>
  );
}

function CheckinPoster({ m, big }) {
  return (
    <div class="poster" style={big ? { flexDirection: 'column', textAlign: 'center', border: 0, padding: 0 } : null}>
      <QR text={m.checkinPayload} size={big ? 420 : 150} accent={CAT_COLORS[m.category]} label={'Check-in code for ' + m.title} />
      <div class="stack" style={{ gap: 6, alignItems: big ? 'center' : 'flex-start' }}>
        <span class="chip lime"><Icon name="scan-line" size={13} />Scan to check in</span>
        <b style={{ fontSize: big ? 28 : 17, fontFamily: 'var(--display)' }}>{m.title}</b>
        <span class="muted">{m.checkin.place}{m.checkin.when ? ' · ' + m.checkin.when : ''}</span>
        <span class="small faint">Or type the code in the app: <b class="mono" style={{ color: 'var(--text)', fontSize: big ? 22 : 14 }}>{m.checkin.code}</b></span>
      </div>
    </div>
  );
}

function MissionDrawer({ hub, m, now, onClose }) {
  const [confirmDel, setConfirmDel] = useState(false);
  const [fullQR, setFullQR] = useState(false);
  const color = CAT_BRIGHT[m.category];
  const setStatus = (st) => hub.call('setMissionStatus', m.id, st).then(() => hub.toast({ title: st === 'live' ? 'Mission is live' : st === 'ended' ? 'Mission ended' : 'Saved as draft', body: st === 'live' ? 'Phones were notified.' : '', icon: 'flag' }));
  const printPoster = () => {
    document.body.classList.add('printing');
    setFullQR(true);
    setTimeout(() => { window.print(); document.body.classList.remove('printing'); }, 300);
  };
  return (
    <Drawer
      onClose={onClose}
      title={<div class="row"><StatusChip status={m.status} /><span class="small faint">Posted {timeAgo(m.createdAt, now)}</span></div>}
      actions={
        <div class="row" style={{ gap: 6 }}>
          <Btn small icon="pencil" onClick={() => go('missions/' + m.id + '/edit')}>Edit</Btn>
          {m.status === 'live' ? <Btn small icon="square" onClick={() => setStatus('ended')}>End</Btn> : <Btn small kind="primary" icon="send" onClick={() => setStatus('live')}>Publish</Btn>}
        </div>
      }
    >
      <div class="m-hero" style={{ background: color }}>
        <span class="ico"><Icon name={m.icon} size={28} stroke={2.2} /></span>
        <div style={{ flex: 1 }}>
          <div class="small" style={{ fontWeight: 700, opacity: 0.7 }}>{m.host ? m.host.name : ''}</div>
          <h2>{m.title}</h2>
          <div class="row" style={{ gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
            <span class="chip" style={{ background: 'rgba(13,14,23,.12)', color: '#0D0E17' }}><Icon name="sparkles" size={13} />{m.xp} XP</span>
            {m.reward ? <span class="chip" style={{ background: 'rgba(13,14,23,.12)', color: '#0D0E17' }}><Icon name="gift" size={13} />{m.reward.title}</span> : null}
            <span class="chip" style={{ background: 'rgba(13,14,23,.12)', color: '#0D0E17' }}><Icon name="clock" size={13} />{m.status === 'live' ? timeLeft(m.endsAt, now) : 'Ended ' + dateShort(m.endsAt)}</span>
          </div>
        </div>
      </div>

      <div class="stat-row">
        <div class="stat"><div class="v">{fmt(m.counts.joined)}</div><div class="l">Joined</div></div>
        <div class="stat"><div class="v">{fmt(m.counts.completed)}</div><div class="l">Completed</div></div>
        <div class="stat"><div class="v">{fmt(m.counts.pending)}</div><div class="l">To review</div></div>
        <div class="stat"><div class="v">{m.team ? Math.floor((m.teamTotal / m.team.goal) * 100) + '%' : pct(m.rate)}</div><div class="l">{m.team ? 'Of team goal' : 'Completion'}</div></div>
      </div>

      <div>
        <div class="lbl" style={{ marginBottom: 6 }}>What young people see</div>
        <p style={{ margin: 0 }} class="muted">{m.description}</p>
      </div>

      <div class="card" style={{ boxShadow: 'none' }}>
        <div class="card-h"><Icon name={VERIFY[m.verify].icon} size={18} /><h3>{m.team ? 'Team step quest' : VERIFY[m.verify].label}</h3></div>
        {m.verify === 'quiz' ? (
          <div class="stack">
            <div class="small muted">Pass mark: {m.quiz.pass} of {m.quiz.questions.length} correct</div>
            {m.quiz.questions.map((q, i) => (
              <div class="q-card">
                <b>{i + 1}. {q.q}</b>
                <div class="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  {q.options.map((o, k) => <span class={'chip' + (k === q.answer ? ' live' : '')}>{k === q.answer ? <Icon name="check" size={13} /> : null}{o}</span>)}
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {m.verify === 'steps' && !m.team ? <div>Goal: <b>{fmt(m.steps.target)} steps</b>, counted by the phone's step sensor from the moment a student accepts.</div> : null}
        {m.team ? (
          <div class="stack">
            <div class="row" style={{ alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontFamily: 'var(--display)', fontSize: 26, fontWeight: 700 }}>{fmt(m.teamTotal)}</span>
              <span class="muted">of {fmt(m.team.goal)} steps</span>
            </div>
            <Bar value={m.teamTotal / m.team.goal} color={CAT_COLORS.body} height={12} />
            <div class="small faint">Everyone who adds steps earns {m.xp} XP when the goal is reached{m.team.completedAt ? ' · Goal reached ' + timeAgo(m.team.completedAt, now) : ''}.</div>
          </div>
        ) : null}
        {m.verify === 'checkin' ? (
          <div class="stack">
            <CheckinPoster m={m} />
            <div class="row">
              <Btn small icon="maximize-2" onClick={() => setFullQR(true)}>Show full screen</Btn>
              <Btn small icon="printer" onClick={printPoster}>Print poster</Btn>
            </div>
          </div>
        ) : null}
        {m.verify === 'photo' ? <div>Students upload: <b>{m.photo.prompt}</b>. You approve each photo under <a href="#/approvals">Approvals</a>.</div> : null}
      </div>

      <div>
        <div class="lbl" style={{ marginBottom: 8 }}>Participants</div>
        {m.participants.length ? (
          <div class="card flush" style={{ boxShadow: 'none' }}>
            <table class="table">
              <tbody>
                {m.participants.map((p) => (
                  <tr style={{ cursor: 'default' }}>
                    <td><div class="row" style={{ gap: 10 }}><Avatar user={p.user} size={28} /><div><div class="tt">{p.user ? p.user.name : 'Deleted'}</div><div class="tsub">{p.user ? p.user.className : ''}</div></div></div></td>
                    <td class="small">
                      {p.status === 'completed' ? <span class="chip live"><Icon name="check" size={13} />Completed</span> : p.status === 'pending' ? <span class="chip pending">Waiting for review</span> : <span class="chip">In progress</span>}
                    </td>
                    <td class="small muted">{m.verify === 'steps' ? fmt(p.steps) + ' steps' : m.verify === 'quiz' && p.score != null ? p.score + '/' + p.total : ''}</td>
                    <td class="small faint num">{timeAgo(p.updatedAt || p.acceptedAt, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div class="muted small">No one has joined yet.</div>}
      </div>

      <div class="row" style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
        <span class="small faint">Mission ID <span class="mono">{m.id}</span></span>
        <span class="spacer" />
        <Btn small kind="danger" icon="trash" onClick={() => setConfirmDel(true)}>Delete mission</Btn>
      </div>

      {confirmDel ? (
        <Modal title="Delete this mission?" onClose={() => setConfirmDel(false)}>
          <p class="muted" style={{ margin: 0 }}>“{m.title}” disappears from every phone and its progress is removed. Vouchers already issued stay valid. This can't be undone.</p>
          <div class="row" style={{ justifyContent: 'flex-end' }}>
            <Btn onClick={() => setConfirmDel(false)}>Keep it</Btn>
            <Btn kind="dark" icon="trash" onClick={() => hub.call('deleteMission', m.id).then(() => { setConfirmDel(false); go('missions'); })}>Delete</Btn>
          </div>
        </Modal>
      ) : null}
      {fullQR && m.verify === 'checkin' ? (
        <Modal title="Check-in code" onClose={() => setFullQR(false)} width="620px">
          <div class="print-area"><CheckinPoster m={m} big /></div>
        </Modal>
      ) : null}
    </Drawer>
  );
}
