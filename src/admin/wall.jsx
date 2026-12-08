import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Icon, Logo, Avatar, QR, fmt, timeAgo, CountUp } from '../shared/ui.jsx';
import { FeedList, useFresh, Btn } from './parts.jsx';
import { hubUrl } from './common.jsx';

// Big-screen view for presentations: join code, live activity, leaderboard, team progress.
export function Wall({ hub, onClose }) {
  const v = hub.view;
  const s = v.stats;
  const [clock, setClock] = useState(Date.now());
  const fresh = useFresh(v.feed);
  useEffect(() => {
    const t = setInterval(() => setClock(Date.now()), 1000);
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => { clearInterval(t); window.removeEventListener('keydown', k); };
  }, []);
  const url = hubUrl(hub.network);
  const teamPct = s.team ? Math.min(1, s.team.total / s.team.goal) : 0;
  return (
    <div class="wall">
      <div class="whead">
        <Logo size={48} />
        <div>
          <h1><span class="wordmark">SideQuest</span> <span style={{ color: '#8E91AD', fontWeight: 500 }}>· {v.hub.name}</span></h1>
          <div style={{ color: '#8E91AD' }}>Real missions. Real rewards. Happening right now.</div>
        </div>
        <div class="clock">{new Date(clock).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div>
        <Btn kind="ghost" iconOnly icon="x" onClick={onClose} title="Close Live Wall (Esc)" />
      </div>

      <div class="panel join">
        <h2 style={{ justifyContent: 'center' }}><Icon name="smartphone" size={22} />Join on your phone</h2>
        <div class="qr">{url ? <QR text={url} size={250} label="Scan to join SideQuest" /> : null}</div>
        <div class="u">{url ? url.replace('http://', '') : 'Connect this computer to Wi-Fi'}</div>
        <div style={{ color: '#8E91AD', fontSize: 15 }}>Open the SideQuest app and scan, or use your camera for the web version.</div>
      </div>

      <div class="panel">
        <h2><span class="dot live" />Live in {v.hub.short}</h2>
        <div style={{ overflow: 'hidden', flex: 1 }}><FeedList items={v.feed} now={clock} limit={9} freshIds={fresh} /></div>
      </div>

      <div class="panel">
        <h2><Icon name="trophy" size={22} style={{ color: '#FFC94D' }} />This week's leaders</h2>
        <ol class="lb">
          {v.leaderboard.slice(0, 8).map((r) => (
            <li>
              <span class="rk">{r.rank}</span>
              <Avatar user={r} size={34} />
              <span>{r.name} <span style={{ color: '#7C7F9C', fontSize: 14 }}>{r.className}</span></span>
              <span class="x">{fmt(r.xp7)} XP</span>
            </li>
          ))}
        </ol>
      </div>

      <div class="foot">
        <div class="panel">
          {s.team ? (
            <div>
              <div class="lbl">Team quest · {s.team.title}</div>
              <div class="row" style={{ alignItems: 'baseline', gap: 10 }}>
                <span class="big"><CountUp value={s.team.km} /> km</span>
                <span style={{ color: '#8E91AD', fontSize: 18 }}>of {fmt(s.team.goalKm)} km · {Math.floor(teamPct * 100)}%</span>
              </div>
              <div class="teambar"><i style={{ width: teamPct * 100 + '%' }} /></div>
            </div>
          ) : null}
        </div>
        <div class="panel"><div class="lbl">Missions completed this week</div><div class="big" style={{ color: '#C6F432' }}><CountUp value={s.completions7} /></div></div>
        <div class="panel"><div class="lbl">Young people active</div><div class="big"><CountUp value={s.active7} /></div></div>
        <div class="panel"><div class="lbl">Rewards redeemed</div><div class="big"><CountUp value={s.redeemed7} /></div></div>
      </div>
    </div>
  );
}
