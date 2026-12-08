import { h } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { Icon, Logo, HostMark, fmt, timeLeft } from '../shared/ui.jsx';
import { CATEGORIES, VERIFY, STEP_LENGTH_M } from '../core/model.js';
import { Btn, CAT_BRIGHT, Switch } from './parts.jsx';
import { go } from './common.jsx';

const DAY = 86400000;
const ICON_CHOICES = ['book-open', 'library', 'pen-line', 'orbit', 'flask-conical', 'cpu', 'palette', 'headphones', 'footprints', 'mountain',
  'dumbbell', 'trophy', 'volleyball', 'person-swimming', 'trees', 'map-pin', 'compass', 'landmark', 'camera', 'heart-handshake'];

const TEMPLATES = [
  { label: 'Reading quiz', icon: 'book-open', d: { category: 'mind', verify: 'quiz', icon: 'book-open', xp: 150, title: 'Read & Quiz: ', summary: 'Read the book, then pass a short quiz in the app.', quiz: { pass: 2, questions: [{ q: '', options: ['', '', ''], answer: 0 }, { q: '', options: ['', '', ''], answer: 0 }] } } },
  { label: 'Step challenge', icon: 'footprints', d: { category: 'body', verify: 'steps', icon: 'footprints', xp: 120, title: 'Weekend Walk: 8,000 steps', summary: 'Hit 8,000 steps in a day. Your phone counts automatically.', steps: { target: 8000 }, team: null } },
  { label: 'Team quest', icon: 'users', d: { category: 'body', verify: 'steps', icon: 'users', xp: 200, title: 'Team Quest: ', summary: 'Everyone’s steps count toward one shared goal.', team: { goal: 300000 } } },
  { label: 'Venue check-in', icon: 'scan-line', d: { category: 'explore', verify: 'checkin', icon: 'map-pin', xp: 120, title: 'Visit: ', summary: 'Go there and scan the code at the entrance.', checkin: { place: '', when: '' } } },
  { label: 'Photo proof', icon: 'camera', d: { category: 'explore', verify: 'photo', icon: 'camera', xp: 160, title: '', summary: 'Do the task, then upload a photo for the host to approve.', photo: { prompt: '' } } },
];

function endOfDay(ts) {
  const d = new Date(ts);
  d.setHours(23, 59, 0, 0);
  return d.getTime();
}
function toDateInput(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function Builder({ hub, editId, presetHost }) {
  const v = hub.view;
  const editing = editId ? v.missions.find((m) => m.id === editId) : null;
  const hosts = v.hosts.filter((x) => x.type !== 'business');
  const [d, setD] = useState(() =>
    editing
      ? JSON.parse(JSON.stringify({
          title: editing.title, summary: editing.summary, description: editing.description, hostId: editing.hostId, category: editing.category,
          verify: editing.verify, icon: editing.icon, xp: editing.xp, rewardId: editing.rewardId || null, endsAt: editing.endsAt,
          quiz: editing.quiz || { pass: 1, questions: [{ q: '', options: ['', ''], answer: 0 }] }, steps: editing.steps || { target: 6000 },
          team: editing.team || null, checkin: editing.checkin || { place: '', when: '' }, photo: editing.photo || { prompt: '' },
        }))
      : {
          title: '', summary: '', description: '', hostId: presetHost && v.hosts.some((x) => x.id === presetHost) ? presetHost : 'h-library',
          category: 'mind', verify: 'quiz', icon: 'book-open', xp: 150, rewardId: null, endsAt: endOfDay(Date.now() + 7 * DAY),
          quiz: { pass: 2, questions: [{ q: '', options: ['', '', ''], answer: 0 }, { q: '', options: ['', '', ''], answer: 0 }] },
          steps: { target: 6000 }, team: null, checkin: { place: '', when: '' }, photo: { prompt: '' },
        }
  );
  const [busy, setBusy] = useState(false);
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const host = v.hosts.find((x) => x.id === d.hostId);
  const reward = d.rewardId ? v.rewards.find((r) => r.id === d.rewardId) : null;
  const realPhones = v.users.filter((u) => !u.sim).length;

  const applyTemplate = (t) => {
    setD((x) => ({ ...x, ...JSON.parse(JSON.stringify(t.d)), hostId: x.hostId }));
  };

  const setQ = (i, patch) => set({ quiz: { ...d.quiz, questions: d.quiz.questions.map((q, k) => (k === i ? { ...q, ...patch } : q)) } });
  const addQ = () => set({ quiz: { ...d.quiz, questions: [...d.quiz.questions, { q: '', options: ['', '', ''], answer: 0 }] } });
  const delQ = (i) => {
    const qs = d.quiz.questions.filter((_, k) => k !== i);
    set({ quiz: { questions: qs, pass: Math.min(d.quiz.pass, Math.max(1, qs.length)) } });
  };

  const payload = (status) => ({
    title: d.title, summary: d.summary, description: d.description || d.summary, hostId: d.hostId, category: d.category, verify: d.verify,
    icon: d.icon, xp: d.xp, rewardId: d.rewardId, endsAt: d.endsAt, status,
    quiz: d.verify === 'quiz' ? d.quiz : undefined,
    steps: d.verify === 'steps' && !d.team ? d.steps : undefined,
    team: d.verify === 'steps' ? (d.team ? { goal: d.team.goal } : null) : undefined,
    checkin: d.verify === 'checkin' ? d.checkin : undefined,
    photo: d.verify === 'photo' ? d.photo : undefined,
  });

  const save = async (status) => {
    setBusy(true);
    try {
      if (editing) {
        await hub.call('updateMission', editing.id, payload(editing.status));
        hub.toast({ title: 'Changes saved', body: editing.status === 'live' ? 'Phones show the new version.' : '', icon: 'check' });
        go('missions/' + editing.id);
      } else {
        const m = await hub.call('createMission', payload(status));
        hub.toast({
          title: status === 'live' ? 'Mission published!' : 'Draft saved',
          body: status === 'live' ? `Sent to ${realPhones} connected phone${realPhones === 1 ? '' : 's'}.` : 'Publish it when you are ready.',
          icon: status === 'live' ? 'send' : 'file-text',
        });
        go('missions/' + m.id);
      }
    } catch (e) { /* toast shown by hub.call */ }
    setBusy(false);
  };

  const quizValid = d.verify !== 'quiz' || d.quiz.questions.every((q) => q.q.trim() && q.options.filter((o) => o.trim()).length >= 2 && (q.options[q.answer] || '').trim());
  const valid = d.title.trim().length > 2 && quizValid;

  return (
    <div>
      <div class="topbar">
        <div class="titles">
          <a class="small" href={editing ? '#/missions/' + editing.id : '#/missions'}><Icon name="arrow-left" size={14} /> {editing ? 'Back to mission' : 'Missions'}</a>
          <h1 style={{ marginTop: 6 }}>{editing ? 'Edit mission' : 'New mission'}</h1>
          <div class="sub">{editing ? 'Changes reach phones as soon as you save.' : 'Publish and it lands on every connected phone, with a notification.'}</div>
        </div>
        <div class="actions">
          {editing ? (
            <Btn kind="primary" icon="check" disabled={!valid || busy} onClick={() => save()}>Save changes</Btn>
          ) : (
            <div class="row">
              <Btn icon="file-text" disabled={!valid || busy} onClick={() => save('draft')}>Save draft</Btn>
              <Btn kind="primary" icon="send" disabled={!valid || busy} onClick={() => save('live')}>Publish mission</Btn>
            </div>
          )}
        </div>
      </div>

      <div class="builder">
        <div class="form">
          {!editing ? (
            <div class="row" style={{ flexWrap: 'wrap' }}>
              <span class="small faint" style={{ fontWeight: 600 }}>Start from</span>
              <div class="templates">{TEMPLATES.map((t) => <button onClick={() => applyTemplate(t)}><Icon name={t.icon} size={14} />{t.label}</button>)}</div>
            </div>
          ) : null}

          <div class="card">
            <div class="section-t"><span class="n">1</span><h3>The mission</h3></div>
            <div class="stack" style={{ gap: 14 }}>
              <div class="field">
                <label for="b-title">Title</label>
                <input id="b-title" class="input" value={d.title} maxLength={70} placeholder="e.g. Library Lates: Makerspace Night" onInput={(e) => set({ title: e.target.value })} />
              </div>
              <div class="field">
                <label for="b-sum">One-line pitch</label>
                <input id="b-sum" class="input" value={d.summary} maxLength={140} placeholder="What's in it for them, in one sentence" onInput={(e) => set({ summary: e.target.value })} />
              </div>
              <div class="field">
                <label for="b-desc">Details</label>
                <textarea id="b-desc" class="textarea" rows={3} maxLength={800} value={d.description} placeholder="Where, when, what to bring and how it's verified." onInput={(e) => set({ description: e.target.value })} />
              </div>
              <div class="grid cols-2" style={{ gap: 14 }}>
                <div class="field">
                  <label for="b-host">Posted by</label>
                  <select id="b-host" class="select" value={d.hostId} onChange={(e) => set({ hostId: e.target.value })}>
                    {hosts.map((x) => <option value={x.id}>{x.name}</option>)}
                  </select>
                </div>
                <div class="field">
                  <label for="b-date">Open until</label>
                  <input id="b-date" class="input" type="date" value={toDateInput(d.endsAt)} min={toDateInput(Date.now())} onChange={(e) => { const t = new Date(e.target.value + 'T00:00').getTime(); if (t) set({ endsAt: endOfDay(t) }); }} />
                </div>
              </div>
              <div class="field">
                <span class="lbl">Category</span>
                <div class="choice-grid">
                  {Object.values(CATEGORIES).map((c) => (
                    <button type="button" class={'choice' + (d.category === c.id ? ' on' : '')} onClick={() => set({ category: c.id })}>
                      <span class="t"><span class="tile" style={{ width: 26, height: 26, borderRadius: 8, background: CAT_BRIGHT[c.id], color: '#0D0E17' }}><Icon name={c.icon} size={15} stroke={2.4} /></span>{c.label}</span>
                      <span class="d">{c.blurb}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div class="field">
                <span class="lbl">Icon</span>
                <div class="icon-pick">
                  {ICON_CHOICES.map((ic) => <button type="button" class={d.icon === ic ? 'on' : ''} onClick={() => set({ icon: ic })} aria-label={ic}><Icon name={ic} size={18} /></button>)}
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="section-t"><span class="n">2</span><h3>How it's verified</h3></div>
            <div class="choice-grid" style={{ marginBottom: 16 }}>
              {Object.values(VERIFY).map((x) => (
                <button type="button" class={'choice' + (d.verify === x.id ? ' on' : '')} onClick={() => set({ verify: x.id })}>
                  <span class="t"><Icon name={x.icon} size={17} />{x.label}</span>
                  <span class="d">{x.how}</span>
                </button>
              ))}
            </div>

            {d.verify === 'quiz' ? (
              <div class="stack" style={{ gap: 12 }}>
                {d.quiz.questions.map((q, i) => (
                  <div class="q-card">
                    <div class="row">
                      <b>Question {i + 1}</b>
                      <span class="spacer" />
                      {d.quiz.questions.length > 1 ? <Btn small kind="ghost" icon="trash" onClick={() => delQ(i)} title="Remove question" iconOnly /> : null}
                    </div>
                    <input class="input" value={q.q} placeholder="Ask about something only a reader would know" onInput={(e) => setQ(i, { q: e.target.value })} aria-label={'Question ' + (i + 1)} />
                    {q.options.map((o, k) => (
                      <div class="q-opt">
                        <input type="radio" name={'ans-' + i} checked={q.answer === k} onChange={() => setQ(i, { answer: k })} aria-label={'Mark answer ' + (k + 1) + ' correct'} />
                        <input class="input" style={{ height: 38 }} value={o} placeholder={'Answer ' + (k + 1)} onInput={(e) => setQ(i, { options: q.options.map((x, j) => (j === k ? e.target.value : x)) })} />
                        {q.options.length > 2 ? <Btn small kind="ghost" iconOnly icon="x" onClick={() => setQ(i, { options: q.options.filter((_, j) => j !== k), answer: q.answer === k ? 0 : q.answer > k ? q.answer - 1 : q.answer })} title="Remove answer" /> : null}
                      </div>
                    ))}
                    {q.options.length < 4 ? <div><Btn small kind="ghost" icon="plus" onClick={() => setQ(i, { options: [...q.options, ''] })}>Add answer</Btn></div> : null}
                    <div class="small faint">The selected circle marks the correct answer.</div>
                  </div>
                ))}
                <div class="row">
                  <Btn small icon="plus" onClick={addQ}>Add question</Btn>
                  <span class="spacer" />
                  <label class="row small" style={{ gap: 8 }}>
                    Pass with
                    <select class="select" style={{ width: 80, height: 34 }} value={d.quiz.pass} onChange={(e) => set({ quiz: { ...d.quiz, pass: Number(e.target.value) } })}>
                      {d.quiz.questions.map((_, k) => <option value={k + 1}>{k + 1}</option>)}
                    </select>
                    of {d.quiz.questions.length} right
                  </label>
                </div>
              </div>
            ) : null}

            {d.verify === 'steps' ? (
              <div class="stack" style={{ gap: 14 }}>
                <div class="row">
                  <Switch on={!!d.team} onChange={(on) => set({ team: on ? { goal: 300000 } : null })} label="Team quest" />
                  <div>
                    <b>Team quest</b>
                    <div class="small muted">Everyone's steps add up to one shared goal for the whole municipality.</div>
                  </div>
                </div>
                {d.team ? (
                  <div class="field">
                    <label for="b-goal">Shared goal: <b>{fmt(d.team.goal)} steps</b> ≈ {fmt(Math.floor((d.team.goal * STEP_LENGTH_M) / 1000))} km</label>
                    <input id="b-goal" class="range" type="range" min={50000} max={1000000} step={10000} value={d.team.goal} onInput={(e) => set({ team: { goal: Number(e.target.value) } })} />
                  </div>
                ) : (
                  <div class="field">
                    <label for="b-target">Daily goal: <b>{fmt(d.steps.target)} steps</b></label>
                    <input id="b-target" class="range" type="range" min={1000} max={20000} step={500} value={d.steps.target} onInput={(e) => set({ steps: { target: Number(e.target.value) } })} />
                    <span class="help">Counted by the phone's step sensor from the moment a student accepts.</span>
                  </div>
                )}
              </div>
            ) : null}

            {d.verify === 'checkin' ? (
              <div class="grid cols-2" style={{ gap: 14 }}>
                <div class="field">
                  <label for="b-place">Where</label>
                  <input id="b-place" class="input" value={d.checkin.place} placeholder="e.g. City Library, 2nd floor" onInput={(e) => set({ checkin: { ...d.checkin, place: e.target.value } })} />
                </div>
                <div class="field">
                  <label for="b-when">When</label>
                  <input id="b-when" class="input" value={d.checkin.when} placeholder="e.g. Thursdays 18:00–20:00" onInput={(e) => set({ checkin: { ...d.checkin, when: e.target.value } })} />
                </div>
                <div class="help span-2">You get a printable QR poster after publishing. Students scan it at the venue to check in.</div>
              </div>
            ) : null}

            {d.verify === 'photo' ? (
              <div class="field">
                <label for="b-prompt">What should the photo show?</label>
                <input id="b-prompt" class="input" value={d.photo.prompt} placeholder="e.g. Your stamped session card" onInput={(e) => set({ photo: { prompt: e.target.value } })} />
                <span class="help">Ask for proof that doesn't show faces, like a stamped card or the finished result.</span>
              </div>
            ) : null}
          </div>

          <div class="card">
            <div class="section-t"><span class="n">3</span><h3>Reward</h3></div>
            <div class="stack" style={{ gap: 16 }}>
              <div class="field">
                <label for="b-xp">Experience points: <b>{d.xp} XP</b></label>
                <input id="b-xp" class="range" type="range" min={50} max={500} step={10} value={d.xp} onInput={(e) => set({ xp: Number(e.target.value) })} />
              </div>
              <div class="field">
                <span class="lbl">Real-world reward</span>
                <div class="choice-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
                  <button type="button" class={'choice' + (!d.rewardId ? ' on' : '')} onClick={() => set({ rewardId: null })}>
                    <span class="t"><Icon name="sparkles" size={16} />XP only</span>
                    <span class="d">Points and badges, no voucher</span>
                  </button>
                  {v.rewards.map((r) => (
                    <button type="button" class={'choice' + (d.rewardId === r.id ? ' on' : '')} onClick={() => set({ rewardId: r.id })} disabled={r.stock === 0}>
                      <span class="t"><HostMark host={r.sponsor} size={20} />{r.title}</span>
                      <span class="d">{r.sponsor ? r.sponsor.name : ''} · {r.stock == null ? 'unlimited' : r.stock + ' left'}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="preview">
          <PhonePreview d={d} host={host} reward={reward} />
          <div class="small faint" style={{ textAlign: 'center', maxWidth: 320 }}>Live preview of the mission on a student's phone.</div>
        </div>
      </div>
    </div>
  );
}

export function PhonePreview({ d, host, reward }) {
  const color = CAT_BRIGHT[d.category];
  const vf = VERIFY[d.verify];
  const how = d.verify === 'steps'
    ? d.team ? `Team goal: ${fmt(d.team.goal)} steps together` : `${fmt(d.steps.target)} steps, counted by your phone`
    : d.verify === 'checkin' ? (d.checkin.place ? `Scan the code at ${d.checkin.place}` : vf.how)
    : d.verify === 'photo' ? (d.photo.prompt || vf.how)
    : `${d.quiz.questions.length} questions · pass with ${d.quiz.pass}`;
  return (
    <div class="phone" aria-label="Phone preview">
      <div class="scr">
        <div class="notch" />
        <div class="pv-notif">
          <Logo size={30} />
          <div style={{ minWidth: 0 }}>
            <b>New quest from {host ? host.name : 'your hub'}</b>
            <span>{d.title || 'Your mission'} · +{d.xp} XP</span>
          </div>
        </div>
        <div class="pv-top">
          <span style={{ width: 34, height: 34, borderRadius: 12, background: '#181A2C', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow-left" size={18} /></span>
          <span style={{ flex: 1 }} />
          {d.verify === 'steps' && d.team ? <span class="pv-chip" style={{ background: '#2A1F1C', color: '#FF9C78' }}><Icon name="users" size={12} />Team quest</span> : null}
        </div>
        <div class="pv-hero" style={{ background: color }}>
          <span class="ico"><Icon name={d.icon} size={26} stroke={2.3} /></span>
          <div style={{ fontSize: 12, fontWeight: 700, opacity: 0.65, marginBottom: 4 }}>{host ? host.name : ''}</div>
          <h4>{d.title || 'Your mission title'}</h4>
          <div class="pv-chips">
            <span class="pv-chip"><Icon name="sparkles" size={12} />+{d.xp} XP</span>
            {reward ? <span class="pv-chip"><Icon name="gift" size={12} />{reward.title}</span> : null}
            <span class="pv-chip"><Icon name="clock" size={12} />{timeLeft(d.endsAt)}</span>
          </div>
        </div>
        <div class="pv-body">
          <p>{d.description || d.summary || 'Describe what young people should do, where and when.'}</p>
          <div class="pv-box">
            <span style={{ width: 36, height: 36, borderRadius: 11, background: '#22253D', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#C6F432', flex: 'none' }}><Icon name={d.team ? 'users' : vf.icon} size={18} /></span>
            <div><b>{d.team ? 'Team step quest' : vf.label}</b>{how}</div>
          </div>
          {reward ? (
            <div class="pv-box">
              <HostMark host={reward.sponsor} size={36} />
              <div><b>{reward.title}</b>From {reward.sponsor ? reward.sponsor.name : ''}</div>
            </div>
          ) : null}
        </div>
        <div class="pv-cta"><Icon name="zap" size={18} stroke={2.5} />Accept mission</div>
      </div>
    </div>
  );
}
