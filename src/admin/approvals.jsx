import { h } from 'preact';
import { useState } from 'preact/hooks';
import { Icon, Avatar, HostMark, timeAgo } from '../shared/ui.jsx';
import { Btn, Empty } from './parts.jsx';

const REASONS = ["The photo is too blurry", "It doesn't show the task", 'Looks like the wrong mission'];

function photoSrc(p) {
  return p.photo || '';
}

function ApprovalCard({ hub, a, now, onZoom }) {
  const [rejecting, setRejecting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = async (approve) => {
    setBusy(true);
    try {
      const r = await hub.call('review', a.id, approve, approve ? 'Approved' : feedback || REASONS[0]);
      hub.toast({
        title: approve ? `Approved for ${a.user ? a.user.name : 'student'}` : 'Sent back with feedback',
        body: approve ? `+${a.mission.xp} XP${r.completion && r.completion.voucher ? ' · voucher issued' : ''}` : 'They can upload a new photo.',
        icon: approve ? 'badge-check' : 'undo-2',
      });
    } catch (e) { setBusy(false); }
  };
  return (
    <div class="card ap">
      <div class="shot" style={{ backgroundImage: `url("${photoSrc(a)}")` }} onClick={() => onZoom(photoSrc(a))} role="button" aria-label="Enlarge photo">
        <span class="age">{timeAgo(a.submittedAt, now)}</span>
      </div>
      <div class="body">
        <div class="row">
          <Avatar user={a.user} size={34} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div class="tt">{a.user ? a.user.name : 'Deleted account'} <span class="faint small" style={{ fontWeight: 500 }}>{a.user ? `${a.user.age} · ${a.user.className}` : ''}</span></div>
            <div class="tsub">{a.user ? a.user.school : ''}</div>
          </div>
        </div>
        <div class="row" style={{ alignItems: 'flex-start' }}>
          <HostMark host={a.mission.host} size={26} />
          <div style={{ minWidth: 0 }}>
            <b>{a.mission.title}</b>
            <div class="small muted">Asked for: {a.mission.prompt}</div>
          </div>
        </div>
        {a.note ? <div class="note">“{a.note}”</div> : null}
        <div class="row small faint" style={{ gap: 6 }}>
          <Icon name="sparkles" size={13} />{a.mission.xp} XP{a.mission.reward ? <span> · <Icon name="gift" size={13} /> {a.mission.reward.title}</span> : null}
        </div>
        {rejecting ? (
          <div class="stack" style={{ gap: 8 }}>
            <div class="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              {REASONS.map((r) => <button class={'chip' + (feedback === r ? ' pending' : '')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setFeedback(r)}>{r}</button>)}
            </div>
            <input class="input" value={feedback} placeholder="Feedback for the student (optional)" onInput={(e) => setFeedback(e.target.value)} aria-label="Feedback" />
            <div class="acts">
              <Btn small onClick={() => setRejecting(false)}>Cancel</Btn>
              <Btn small kind="dark" icon="undo-2" disabled={busy} onClick={() => decide(false)}>Send back</Btn>
            </div>
          </div>
        ) : (
          <div class="acts">
            <Btn icon="undo-2" disabled={busy} onClick={() => setRejecting(true)}>Send back</Btn>
            <Btn kind="primary" icon="check" disabled={busy} onClick={() => decide(true)}>Approve</Btn>
          </div>
        )}
      </div>
    </div>
  );
}

export function Approvals({ hub, now }) {
  const v = hub.view;
  const [zoom, setZoom] = useState(null);
  return (
    <div>
      <div class="topbar">
        <div class="titles">
          <h1>Approvals</h1>
          <div class="sub">Photo proof from young people. Approving gives XP and issues the reward voucher instantly.</div>
        </div>
      </div>
      {v.approvals.length ? (
        <div class="ap-grid">
          {v.approvals.map((a) => <ApprovalCard key={a.id} hub={hub} a={a} now={now} onZoom={setZoom} />)}
        </div>
      ) : (
        <div class="card"><Empty icon="clipboard-check" title="All caught up">New photo proofs appear here the moment a student sends one.</Empty></div>
      )}
      {zoom ? <div class="zoom" onClick={() => setZoom(null)}><img src={zoom} alt="Submitted photo" /></div> : null}
    </div>
  );
}
