import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon, HostMark, fmt, timeLeft, timeAgo } from '../../shared/ui.jsx';
import { VERIFY, STEP_LENGTH_M } from '../../core/model.js';
import { native } from '../native.js';
import { stepsFor, addDemoSteps } from '../steps.js';
import { CAT, statusOf } from './home.jsx';
import { ScannerView, PhotoCapture } from './camera.jsx';

function photoUrl(app, p) {
  if (!p) return '';
  if (p.startsWith('/') && app.cfg.base) return app.cfg.base + p;
  return p;
}

export function MissionScreen({ app, data, m }) {
  const st = statusOf(m);
  const [busy, setBusy] = useState(false);
  const color = CAT[m.category];
  const u = data.user;
  const consentPending = u.consent && u.consent.required && u.consent.status !== 'approved';
  const vf = VERIFY[m.verify];
  const voucher = m.mine && m.mine.voucherId ? data.vouchers.find((v) => v.id === m.mine.voucherId) : null;

  const proceed = (mission) => {
    const target = { quiz: 'quiz', steps: 'steps', checkin: 'checkin', photo: 'photo' }[mission.verify];
    app.push({ name: target, id: mission.id });
  };
  const accept = async () => {
    setBusy(true);
    try {
      await app.call('accept', m.id);
      native.vibrate([0, 30, 40, 30]);
      if (m.verify === 'steps') { native.startSteps(); app.push({ name: 'steps', id: m.id }); }
      else app.toast({ title: 'Mission accepted', body: m.verify === 'quiz' ? 'Take the quiz when you have read it.' : m.verify === 'checkin' ? `Scan the code at ${m.checkin.place}.` : 'Send your photo when you are done.' });
    } catch (e) { /* toast shown */ }
    setBusy(false);
  };

  let cta;
  if (st === 'done') {
    cta = voucher
      ? <button class="btn primary" onClick={() => app.push({ name: 'voucher', id: voucher.id })}><Icon name="ticket" size={20} />Show my reward</button>
      : <button class="btn" disabled><Icon name="circle-check" size={20} />Completed · +{m.mine.xp || m.xp} XP</button>;
  } else if (st === 'pending') {
    cta = <button class="btn" disabled><Icon name="hourglass" size={20} />Waiting for {m.host ? m.host.name : 'the host'}</button>;
  } else if (!m.mine) {
    cta = consentPending
      ? <button class="btn" disabled><Icon name="lock" size={20} />Needs parent approval</button>
      : <button class="btn primary" disabled={busy} onClick={accept}>{busy ? <Icon name="loader-circle" size={20} class="spin" /> : <Icon name="zap" size={20} />}Accept mission</button>;
  } else {
    const label = { quiz: 'Start the quiz', steps: m.team ? 'Add my steps' : 'Open step tracker', checkin: 'Scan check-in code', photo: m.mine.feedback ? 'Send a new photo' : 'Add photo proof' }[m.verify];
    const icon = { quiz: 'list-checks', steps: 'footprints', checkin: 'scan-line', photo: 'camera' }[m.verify];
    cta = <button class="btn primary" onClick={() => proceed(m)}><Icon name={icon} size={20} />{label}</button>;
  }

  const how = m.verify === 'quiz' ? `${m.quiz.questions.length} questions. Get ${m.quiz.pass} right to complete it.`
    : m.team ? `Shared goal of ${fmt(m.team.goal)} steps. Every step you walk is added for the whole town.`
    : m.verify === 'steps' ? `Walk ${fmt(m.steps.target)} steps. Your phone counts them from the moment you accept.`
    : m.verify === 'checkin' ? `${m.checkin.place}${m.checkin.when ? ' · ' + m.checkin.when : ''}. Scan the QR code there.`
    : `${m.photo.prompt}. ${m.host ? m.host.name : 'The host'} checks it and approves.`;

  return (
    <div class="screen push">
      <div class="scroll">
        <div class="hero" style={{ background: color }}>
          <div class="bar">
            <button class="back" onClick={app.pop} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
            <span class="spacer" />
            {m.isNew && !m.mine ? <span class="chip dark">NEW</span> : null}
            {m.team ? <span class="chip dark"><Icon name="users" size={13} />Team quest</span> : null}
          </div>
          <span class="ico"><Icon name={m.icon} size={32} stroke={2.2} /></span>
          <div class="hostline">{m.host ? <HostMark host={m.host} size={20} radius={6} /> : null}{m.host ? m.host.name : ''}</div>
          <h2>{m.title}</h2>
          <div class="chips">
            <span class="chip dark"><Icon name="sparkles" size={13} />+{m.xp} XP</span>
            {m.reward ? <span class="chip dark"><Icon name="gift" size={13} />{m.reward.title}</span> : null}
            <span class="chip dark"><Icon name="clock" size={13} />{timeLeft(m.endsAt)}</span>
          </div>
        </div>
        <div class="detail-body">
          {st === 'done' ? (
            <div class="notice good"><Icon name="party-popper" size={22} /><div><b>Quest complete!</b>You earned {m.mine.xp || m.xp} XP {timeAgo(m.mine.completedAt)}{voucher ? ' and a reward is in your wallet.' : '.'}</div></div>
          ) : null}
          {st === 'pending' ? (
            <div class="notice wait"><Icon name="hourglass" size={22} /><div><b>Your photo is with the host</b>You'll get a notification the moment it's approved.</div></div>
          ) : null}
          {st === 'active' && m.mine.feedback && m.verify === 'photo' ? (
            <div class="notice bad"><Icon name="undo-2" size={22} /><div><b>The host asked for a new photo</b>{m.mine.feedback}</div></div>
          ) : null}
          {st === 'active' && m.verify === 'quiz' && m.mine.attempts ? (
            <div class="notice bad"><Icon name="rotate-ccw" size={22} /><div><b>Last try: {m.mine.score}/{m.mine.total}</b>You need {m.quiz.pass}. Have another look at the book and try again.</div></div>
          ) : null}
          {consentPending && !m.mine ? (
            <div class="notice wait"><Icon name="shield-check" size={22} /><div><b>Waiting for your parent</b>Once {u.consent.parentEmail} approves, you can join missions.</div></div>
          ) : null}

          <p>{m.description || m.summary}</p>

          {m.team ? (
            <div class="box" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div class="row"><span class="bi" style={{ color: CAT.body }}><Icon name="users" size={20} /></span><div><b>{fmt(m.team.km)} km walked together</b><span class="bt">{m.team.contributors} people · goal {fmt(Math.floor((m.team.goal * STEP_LENGTH_M) / 1000))} km</span></div></div>
              <div class="xpbar" style={{ height: 12 }}><i style={{ width: Math.min(100, (m.team.total / m.team.goal) * 100) + '%', background: CAT.body }} /></div>
              {m.mine ? <span class="bt">Your contribution: <b style={{ display: 'inline', fontSize: 14 }}>{fmt(m.mine.steps)} steps</b></span> : null}
            </div>
          ) : null}

          <div class="box">
            <span class="bi"><Icon name={m.team ? 'users' : vf.icon} size={20} /></span>
            <div><b>How it's verified</b><span class="bt">{how}</span></div>
          </div>
          {m.reward ? (
            <div class="box">
              <HostMark host={m.reward.sponsor} size={42} radius={13} />
              <div style={{ flex: 1 }}><b>{m.reward.title}</b><span class="bt">From {m.reward.sponsor ? m.reward.sponsor.name : ''}. {m.reward.detail}</span>
                {m.reward.stock != null ? <div class="faint" style={{ fontSize: 12.5, marginTop: 4 }}>{m.reward.stock > 0 ? `${m.reward.stock} left` : 'All claimed — you still get the XP'}</div> : null}
              </div>
            </div>
          ) : (
            <div class="box"><span class="bi" style={{ color: 'var(--gold)' }}><Icon name="sparkles" size={20} /></span><div><b>XP and badges</b><span class="bt">This one is about the glory: {m.xp} XP toward your next level.</span></div></div>
          )}
          <div class="row faint" style={{ fontSize: 13, justifyContent: 'center', gap: 14, padding: '4px 0' }}>
            <span class="row" style={{ gap: 5 }}><Icon name="users" size={15} />{m.joined} joined</span>
            <span class="row" style={{ gap: 5 }}><Icon name="circle-check" size={15} />{m.completed} completed</span>
          </div>
          {st === 'active' && !m.team ? (
            <button class="btn ghost small" style={{ alignSelf: 'center' }} onClick={() => app.call('leave', m.id).then(app.pop).catch(() => {})}>Leave this mission</button>
          ) : null}
        </div>
      </div>
      <div class="cta">{cta}</div>
    </div>
  );
}

export function QuizScreen({ app, m }) {
  const qs = m.quiz.questions;
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const allAnswered = answers.filter((a) => a != null).length === qs.length;

  const choose = (k) => {
    native.vibrate(12);
    const a = answers.slice();
    a[i] = k;
    setAnswers(a);
    if (i < qs.length - 1) setTimeout(() => setI(i + 1), 280);
  };
  const submit = async () => {
    setBusy(true);
    try {
      const r = await app.call('quiz', m.id, answers);
      if (r.passed) { app.pop(); app.reveal(r.completion); return; }
      native.vibrate([0, 80, 60, 80]);
      setResult(r);
    } catch (e) { /* toast shown */ }
    setBusy(false);
  };

  if (result) {
    return (
      <div class="screen push">
        <div class="quiz-top"><button class="iconbtn" onClick={app.pop} aria-label="Close"><Icon name="x" size={20} /></button></div>
        <div class="scroll">
          <div class="result">
            <span class="chip" style={{ background: 'rgba(255,107,122,.14)', color: 'var(--danger)' }}>Not yet</span>
            <div class="score">{result.score}/{result.total}</div>
            <h2 style={{ fontSize: 24 }}>So close!</h2>
            <p class="muted" style={{ margin: 0 }}>You need {result.pass} right to finish this quest. Skim the chapters again and have another go.</p>
            <div class="stack" style={{ width: '100%', marginTop: 10 }}>
              {qs.map((q, k) => (
                <div class="box" style={{ alignItems: 'center' }}>
                  <span class="bi" style={{ color: result.results[k] ? 'var(--lime)' : 'var(--danger)' }}><Icon name={result.results[k] ? 'check' : 'x'} size={20} stroke={3} /></span>
                  <span style={{ textAlign: 'left', fontSize: 14 }}>{q.q}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div class="cta"><button class="btn primary" onClick={() => { setResult(null); setAnswers([]); setI(0); }}><Icon name="rotate-ccw" size={20} />Try again</button></div>
      </div>
    );
  }

  const q = qs[i];
  return (
    <div class="screen push">
      <div class="quiz-top">
        <button class="iconbtn" onClick={app.pop} aria-label="Close quiz"><Icon name="x" size={20} /></button>
        <div class="qdots">{qs.map((_, k) => <i class={answers[k] != null || k === i ? 'on' : ''} style={k === i ? { opacity: 0.6 } : null} />)}</div>
      </div>
      <div class="scroll">
        <div class="question" key={i}>
          <div class="qn">QUESTION {i + 1} OF {qs.length}</div>
          <h2>{q.q}</h2>
        </div>
        <div class="answers">
          {q.options.map((o, k) => (
            <button class={'answer' + (answers[i] === k ? ' sel' : '')} onClick={() => choose(k)}>
              <span class="k">{'ABCD'[k]}</span>{o}
            </button>
          ))}
        </div>
        {i > 0 ? <div class="center"><button class="btn ghost small" onClick={() => setI(i - 1)}><Icon name="arrow-left" size={16} />Previous question</button></div> : null}
      </div>
      <div class="cta">
        {allAnswered ? (
          <button class="btn primary" disabled={busy} onClick={submit}>{busy ? <Icon name="loader-circle" size={20} class="spin" /> : <Icon name="send" size={20} />}Check my answers</button>
        ) : (
          <button class="btn" disabled>{answers.filter((a) => a != null).length} of {qs.length} answered</button>
        )}
      </div>
    </div>
  );
}

function Ring({ value, color, size = 260, stroke = 20 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2A2E4A" stroke-width={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} stroke-width={stroke} stroke-linecap="round"
        stroke-dasharray={c} stroke-dashoffset={c * (1 - Math.min(1, value))} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(.2,.8,.2,1)' }} />
    </svg>
  );
}

export function StepsScreen({ app, m }) {
  const reported = m.mine ? m.mine.steps : 0;
  const [s, setS] = useState(() => stepsFor(m.id, reported));
  const lastSent = useRef(reported);
  const sending = useRef(false);
  const hasSensor = native.hasStepSensor();
  const target = m.team ? m.team.goal : m.steps.target;

  useEffect(() => {
    native.startSteps();
    const t = setInterval(() => setS(stepsFor(m.id, lastSent.current)), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (s.steps <= lastSent.current || sending.current) return;
    sending.current = true;
    const value = s.steps;
    app.client().call('steps', m.id, value).then((r) => {
      lastSent.current = Math.max(lastSent.current, r.steps);
      if (r.completion) { native.vibrate([0, 60, 80, 60]); app.pop(); app.reveal(r.completion); }
      app.refresh();
    }).catch(() => {}).finally(() => { sending.current = false; });
  }, [s.steps]);

  const teamTotal = m.team ? m.team.total - reported + s.steps : 0;
  const progress = m.team ? teamTotal / m.team.goal : s.steps / target;
  const demo = () => { addDemoSteps(m.id, 500); native.vibrate(15); setS(stepsFor(m.id, lastSent.current)); };

  return (
    <div class="screen push">
      <div class="topbar">
        <button class="iconbtn" onClick={app.pop} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
        <h1 style={{ fontSize: 20 }}>{m.team ? 'Team quest' : 'Step tracker'}</h1>
      </div>
      <div class="scroll pad">
        <div class="center" style={{ marginTop: 4 }}>
          <span class="source">
            <span class={'dot ' + (s.sensorLive ? 'live' : 'warn')} />
            {s.sensorLive ? "Counting with your phone's step sensor" : hasSensor ? 'Waiting for the step sensor…' : 'No step sensor here: demo steps only'}
          </span>
        </div>
        <div class="ring-wrap">
          <Ring value={progress} color={CAT.body} />
          <div class="inner">
            {m.team ? (
              <span>
                <div class="steps-n">{fmt(Math.floor((teamTotal * STEP_LENGTH_M) / 1000))}<span style={{ fontSize: 24 }}> km</span></div>
                <div class="muted" style={{ marginTop: 6 }}>of {fmt(Math.floor((m.team.goal * STEP_LENGTH_M) / 1000))} km together</div>
              </span>
            ) : (
              <span>
                <div class="steps-n">{fmt(s.steps)}</div>
                <div class="muted" style={{ marginTop: 6 }}>of {fmt(target)} steps</div>
              </span>
            )}
          </div>
        </div>
        <h2 class="center" style={{ fontSize: 22, margin: '18px 0 6px' }}>{m.title}</h2>
        <p class="muted center" style={{ margin: '0 0 18px' }}>
          {m.team ? `You've added ${fmt(s.steps)} steps. Keep your phone with you and every step counts for ${m.team.contributors} people.`
            : progress >= 1 ? 'Goal reached! Sending it to the hub…' : `${fmt(Math.max(0, target - s.steps))} steps to go. Keep the app open or come back later — steps keep counting.`}
        </p>
        <div class="stack">
          <div class="box"><span class="bi"><Icon name="footprints" size={20} /></span><div><b>{fmt(s.sensor)} steps from the sensor</b><span class="bt">Since you joined this mission</span></div></div>
          {s.demo ? <div class="box"><span class="bi" style={{ color: 'var(--gold)' }}><Icon name="sparkles" size={20} /></span><div><b>{fmt(s.demo)} demo steps</b><span class="bt">Added with the demo button for presentations</span></div></div> : null}
        </div>
        <div style={{ height: 24 }} />
      </div>
      <div class="cta">
        <button class="btn outline" onClick={demo}><Icon name="plus" size={20} />Add 500 demo steps</button>
      </div>
    </div>
  );
}

export function CheckinScreen({ app, m }) {
  const check = async (text) => {
    try {
      const r = await app.call('checkin', m.id, text);
      native.vibrate([0, 60, 80, 60]);
      app.pop();
      if (r.completion) app.reveal(r.completion);
    } catch (e) { /* toast shown; scanner keeps going */ }
  };
  return (
    <ScannerView
      title="Check in"
      hint={`Scan the SideQuest code at ${m.checkin.place}.`}
      manualPlaceholder="6-letter code"
      onClose={app.pop}
      onResult={check}
    />
  );
}

export function PhotoScreen({ app, m }) {
  const [photo, setPhoto] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  if (!photo) return <PhotoCapture prompt={m.photo.prompt} onClose={app.pop} onPhoto={setPhoto} />;

  const send = async () => {
    setBusy(true);
    try {
      await app.call('photo', m.id, { photo, note });
      native.vibrate([0, 40, 60, 40]);
      setSent(true);
    } catch (e) { setBusy(false); }
  };

  if (sent) {
    return (
      <div class="screen push">
        <div class="scroll">
          <div class="result" style={{ paddingTop: 80 }}>
            <span style={{ width: 96, height: 96, borderRadius: 32, background: 'var(--gold)', color: 'var(--ink)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="send" size={44} /></span>
            <h2 style={{ fontSize: 28 }}>Sent for review</h2>
            <p class="muted" style={{ margin: 0, maxWidth: 300 }}>{m.host ? m.host.name : 'The host'} will check your photo. You'll get a notification when it's approved{app.cfg.mode === 'demo' ? ' (in demo mode that takes a few seconds)' : ''}.</p>
          </div>
        </div>
        <div class="cta"><button class="btn primary" onClick={app.pop}>Back to the mission</button></div>
      </div>
    );
  }

  return (
    <div class="screen push">
      <div class="topbar">
        <button class="iconbtn" onClick={() => setPhoto(null)} aria-label="Retake"><Icon name="arrow-left" size={20} /></button>
        <h1 style={{ fontSize: 20 }}>Your proof</h1>
      </div>
      <div class="scroll pad">
        <img src={photo} alt="Your photo" style={{ width: '100%', borderRadius: 22, display: 'block', maxHeight: '48vh', objectFit: 'cover', background: '#000' }} />
        <div class="field" style={{ marginTop: 16 }}>
          <label for="note">Note for {m.host ? m.host.name : 'the host'} (optional)</label>
          <textarea id="note" class="input" style={{ height: 96, padding: 14, resize: 'none' }} maxLength={280} value={note} placeholder="Anything they should know?" onInput={(e) => setNote(e.target.value)} />
        </div>
        <div class="banner info" style={{ margin: '14px 0 0' }}><Icon name="shield-check" size={20} /><div><b>Only the host sees this</b>Avoid photos of other people's faces. The photo is stored on your town's hub, not online.</div></div>
        <div style={{ height: 20 }} />
      </div>
      <div class="cta">
        <div class="row">
          <button class="btn" style={{ width: 'auto', flex: 'none', padding: '0 18px' }} onClick={() => setPhoto(null)}><Icon name="rotate-ccw" size={20} /></button>
          <button class="btn primary" disabled={busy} onClick={send}>{busy ? <Icon name="loader-circle" size={20} class="spin" /> : <Icon name="send" size={20} />}Send to {m.host ? m.host.name.split(' ')[0] : 'host'}</button>
        </div>
      </div>
    </div>
  );
}

// Scan anything: a venue's check-in code completes the matching mission straight away.
export function GlobalScan({ app, data }) {
  const handle = async (text) => {
    let res;
    try { res = await app.call('resolveScan', text); } catch (e) { return; }
    if (res.kind === 'url') {
      app.toast({ title: 'That is a hub code', body: `You're already connected to ${data.hub.name}.` });
      app.pop();
      return;
    }
    if (res.kind === 'checkin') {
      try {
        const r = await app.call('checkin', res.missionId, res.code);
        app.pop();
        if (r.completion) app.reveal(r.completion);
      } catch (e) { /* toast shown */ }
    }
  };
  return <ScannerView title="Scan a code" hint="Point at a SideQuest check-in code at a library, club or venue." manualPlaceholder="6-letter code" onClose={app.pop} onResult={handle} />;
}
