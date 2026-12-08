// The SideQuest engine. Pure state + actions, no I/O. The hub wraps it with HTTP and
// server-sent events; the app's offline demo mode runs the very same engine in the browser.

import { CATEGORIES, VERIFY, BADGES, HOST_TYPES, levelInfo, STEP_LENGTH_M } from './model.js';
import { DAY, HOUR, MIN, uid, makeCode, pick, randInt, startOfDay, firstName } from './util.js';
import { createSeed, voucherCode, SIM_PHOTOS } from './seed.js';

export const STATE_VERSION = 3;

export class SQError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// Methods a student device may call. The hub injects the caller's userId as the first argument.
export const STUDENT_METHODS = ['me', 'accept', 'leave', 'quiz', 'steps', 'checkin', 'photo', 'updateProfile', 'deleteMe', 'markInboxRead', 'resolveScan'];
export const ADMIN_METHODS = [
  'adminView', 'createMission', 'updateMission', 'setMissionStatus', 'deleteMission', 'review',
  'createReward', 'updateReward', 'findVoucher', 'redeemVoucher', 'approveConsent', 'updateSettings', 'resetDemo', 'simTick',
];

export function createStore(opts = {}) {
  const now = opts.now || (() => Date.now());
  const rng = opts.rng || Math.random;
  let s = opts.state && opts.state.v === STATE_VERSION ? opts.state : createSeed(now(), opts.seed || 7);
  const listeners = new Set();
  const persist = opts.persist || null;

  // ---------- lookups ----------
  const byId = (arr, id) => arr.find((x) => x.id === id);
  const host = (id) => byId(s.hosts, id);
  const reward = (id) => byId(s.rewards, id);
  const mission = (id) => byId(s.missions, id);
  const user = (id) => byId(s.users, id);
  const partOf = (userId, missionId) => s.parts.find((p) => p.userId === userId && p.missionId === missionId);

  function emit(evt) {
    for (const l of listeners) {
      try { l(evt); } catch (e) { /* a broken listener must not break the engine */ }
    }
  }
  function save() { if (persist) persist(s); }

  function addFeed(item) {
    const f = { id: uid('f', rng), at: now(), ...item };
    s.feed.unshift(f);
    if (s.feed.length > 250) s.feed.length = 250;
    emit({ type: 'feed', scope: 'all', item: f });
    return f;
  }

  // Inbox entries for real (non-simulated) users, so the app can show a notification list.
  function inboxPush(userIds, title, body, extra = {}) {
    const ids = userIds === 'all' ? s.users.filter((u) => !u.sim).map((u) => u.id) : userIds;
    for (const id of ids) {
      const list = (s.inbox[id] = s.inbox[id] || []);
      list.unshift({ id: uid('n', rng), at: now(), title, body, read: false, ...extra });
      if (list.length > 30) list.length = 30;
    }
  }

  // ---------- derived values ----------
  function teamTotal(m) {
    if (!m.team) return 0;
    let t = m.team.base || 0;
    for (const p of s.parts) if (p.missionId === m.id) t += p.steps || 0;
    return t;
  }

  function earnedBadges(userId) {
    const comps = s.parts
      .filter((p) => p.userId === userId && p.status === 'completed')
      .sort((a, b) => a.completedAt - b.completedAt);
    const out = [];
    const counts = { mind: 0, body: 0, explore: 0 };
    const cats = new Set();
    const catBadge = { mind: 'bookworm', body: 'mover', explore: 'explorer' };
    comps.forEach((p, i) => {
      const m = mission(p.missionId);
      if (!m) return;
      if (i === 0) out.push({ id: 'first', at: p.completedAt });
      counts[m.category]++;
      if (counts[m.category] === 3) out.push({ id: catBadge[m.category], at: p.completedAt });
      if (!cats.has(m.category)) {
        cats.add(m.category);
        if (cats.size === 3) out.push({ id: 'allround', at: p.completedAt });
      }
    });
    const teamPart = s.parts.find((p) => p.userId === userId && (p.steps || 0) > 0 && mission(p.missionId) && mission(p.missionId).team);
    if (teamPart) out.push({ id: 'team', at: teamPart.updatedAt || teamPart.acceptedAt });
    const days = Array.from(new Set(comps.map((p) => startOfDay(p.completedAt)))).sort((a, b) => a - b);
    for (let i = 2; i < days.length; i++) {
      if (days[i] - days[i - 2] <= 2 * DAY + 2 * HOUR) { out.push({ id: 'streak', at: days[i] }); break; }
    }
    return out;
  }

  function currentStreak(userId) {
    const days = new Set(
      s.parts.filter((p) => p.userId === userId && p.status === 'completed').map((p) => startOfDay(p.completedAt))
    );
    let d = startOfDay(now());
    if (!days.has(d)) d = startOfDay(d - HOUR); // yesterday still keeps the streak alive
    let n = 0;
    while (days.has(d)) { n++; d = startOfDay(d - HOUR); }
    return n;
  }

  function userStats(userId) {
    const comps = s.parts.filter((p) => p.userId === userId && p.status === 'completed');
    const byCat = { mind: 0, body: 0, explore: 0 };
    for (const p of comps) {
      const m = mission(p.missionId);
      if (m) byCat[m.category]++;
    }
    const steps = s.parts.filter((p) => p.userId === userId).reduce((a, p) => a + (p.steps || 0), 0);
    return { completed: comps.length, byCat, streak: currentStreak(userId), steps, vouchers: s.vouchers.filter((v) => v.userId === userId).length };
  }

  function leaderboard() {
    const since = now() - 7 * DAY;
    const xp7 = new Map();
    for (const p of s.parts) {
      if (p.status === 'completed' && p.completedAt >= since) xp7.set(p.userId, (xp7.get(p.userId) || 0) + (p.xp || 0));
    }
    const rows = s.users.map((u) => ({
      userId: u.id, name: u.name, className: u.className, school: u.school, avatar: u.avatar,
      xp7: xp7.get(u.id) || 0, xp: u.xp, level: levelInfo(u.xp).level, sim: !!u.sim,
    }));
    rows.sort((a, b) => b.xp7 - a.xp7 || b.xp - a.xp || a.name.localeCompare(b.name));
    rows.forEach((r, i) => { r.rank = i + 1; });
    return rows;
  }

  // ---------- views ----------
  function hostView(h) {
    if (!h) return null;
    return { id: h.id, name: h.name, type: h.type, color: h.color, icon: (HOST_TYPES[h.type] || {}).icon || 'building', role: h.role || null };
  }

  function rewardView(r) {
    if (!r) return null;
    return { id: r.id, title: r.title, kind: r.kind, detail: r.detail, stock: r.stock, sponsor: hostView(host(r.sponsorId)) };
  }

  function voucherView(v) {
    const r = reward(v.rewardId);
    const m = mission(v.missionId);
    return { id: v.id, code: v.code, status: v.status, issuedAt: v.issuedAt, redeemedAt: v.redeemedAt, reward: rewardView(r), missionTitle: m ? m.title : '', missionId: v.missionId };
  }

  function partView(p, includePhoto) {
    if (!p) return null;
    return {
      id: p.id, status: p.status, acceptedAt: p.acceptedAt, updatedAt: p.updatedAt, completedAt: p.completedAt || null,
      submittedAt: p.submittedAt || null, steps: p.steps || 0, score: p.score == null ? null : p.score, total: p.total || null,
      attempts: p.attempts || 0, feedback: p.feedback || null, xp: p.xp || null, note: p.note || null,
      photo: includePhoto ? p.photo || null : undefined, voucherId: p.voucherId || null,
    };
  }

  function missionCounts(m) {
    let joined = 0, completed = 0, pending = 0, active = 0;
    for (const p of s.parts) {
      if (p.missionId !== m.id) continue;
      joined++;
      if (p.status === 'completed') completed++;
      else if (p.status === 'pending') pending++;
      else active++;
    }
    return { joined, completed, pending, active };
  }

  function missionForUser(m, userId) {
    const counts = missionCounts(m);
    const mine = partOf(userId, m.id);
    const out = {
      id: m.id, title: m.title, summary: m.summary, description: m.description, category: m.category, verify: m.verify,
      xp: m.xp, icon: m.icon, status: m.status, createdAt: m.createdAt, endsAt: m.endsAt,
      host: hostView(host(m.hostId)), reward: m.rewardId ? rewardView(reward(m.rewardId)) : null,
      joined: counts.joined, completed: counts.completed, isNew: now() - m.createdAt < 2 * DAY,
      mine: partView(mine, true),
    };
    if (m.verify === 'quiz') out.quiz = { pass: m.quiz.pass, questions: m.quiz.questions.map((q) => ({ q: q.q, options: q.options })) };
    if (m.verify === 'steps' && m.steps) out.steps = { target: m.steps.target };
    if (m.team) {
      const contributors = s.parts.filter((p) => p.missionId === m.id && (p.steps || 0) > 0).length;
      out.team = { goal: m.team.goal, total: teamTotal(m), contributors, completedAt: m.team.completedAt || null, km: Math.floor((teamTotal(m) * STEP_LENGTH_M) / 1000) };
    }
    if (m.verify === 'checkin') out.checkin = { place: m.checkin.place, when: m.checkin.when };
    if (m.verify === 'photo') out.photo = { prompt: m.photo.prompt };
    return out;
  }

  function feedView(f, forAdmin) {
    const u = f.userId ? user(f.userId) : null;
    const m = f.missionId ? mission(f.missionId) : null;
    const r = f.rewardId ? reward(f.rewardId) : null;
    const h = f.hostId ? host(f.hostId) : m ? host(m.hostId) : null;
    return {
      id: f.id, at: f.at, kind: f.kind, xp: f.xp || null, steps: f.steps || null, level: f.level || null,
      user: u ? { id: u.id, name: forAdmin ? u.name : firstName(u.name), className: u.className, avatar: u.avatar, sim: !!u.sim } : null,
      mission: m ? { id: m.id, title: m.title, category: m.category } : null,
      reward: r ? { id: r.id, title: r.title, sponsor: (host(r.sponsorId) || {}).name || '' } : null,
      host: hostView(h),
    };
  }

  function me(userId) {
    const u = user(userId);
    if (!u) throw new SQError('no_user', 'This account no longer exists on the hub.');
    const missions = s.missions
      .filter((m) => m.status === 'live' || partOf(userId, m.id))
      .map((m) => missionForUser(m, userId));
    const board = leaderboard();
    const mine = board.find((r) => r.userId === userId);
    return {
      hub: { id: s.hub.id, name: s.hub.name, short: s.hub.short },
      serverTime: now(),
      user: {
        id: u.id, name: u.name, age: u.age, school: u.school, className: u.className, avatar: u.avatar, xp: u.xp,
        level: levelInfo(u.xp), consent: u.consent, createdAt: u.createdAt,
        badges: earnedBadges(userId), stats: userStats(userId),
      },
      missions,
      vouchers: s.vouchers.filter((v) => v.userId === userId).sort((a, b) => b.issuedAt - a.issuedAt).map(voucherView),
      leaderboard: { week: board.slice(0, 20), me: mine || null, classmates: board.filter((r) => r.className === u.className) },
      feed: s.feed.filter((f) => ['complete', 'team', 'publish', 'levelup', 'redeem'].includes(f.kind)).slice(0, 25).map((f) => feedView(f, false)),
      inbox: (s.inbox[userId] || []).slice(0, 30),
      hosts: s.hosts.map(hostView),
    };
  }

  // ---------- student actions ----------
  function requireUser(userId) {
    const u = user(userId);
    if (!u) throw new SQError('no_user', 'This account no longer exists on the hub.');
    return u;
  }

  function requireLiveMission(missionId) {
    const m = mission(missionId);
    if (!m) throw new SQError('no_mission', 'That mission was removed by the host.');
    if (m.status !== 'live') throw new SQError('mission_closed', 'This mission is no longer open.');
    if (m.endsAt && m.endsAt < now()) throw new SQError('mission_closed', 'This mission has passed its deadline.');
    return m;
  }

  function accept(userId, missionId) {
    const u = requireUser(userId);
    if (u.consent && u.consent.required && u.consent.status !== 'approved') {
      throw new SQError('consent', 'A parent needs to approve your account before you can join missions.');
    }
    const m = requireLiveMission(missionId);
    let p = partOf(userId, missionId);
    if (p) return partView(p, true);
    p = { id: uid('p', rng), userId, missionId, status: 'active', acceptedAt: now(), updatedAt: now(), steps: 0, attempts: 0 };
    s.parts.push(p);
    u.lastActive = now();
    addFeed({ kind: 'join', userId, missionId });
    emit({ type: 'part', scope: 'user', userId, missionId });
    save();
    return partView(p, true);
  }

  function leave(userId, missionId) {
    const p = partOf(userId, missionId);
    if (!p) return { ok: true };
    if (p.status === 'completed' || p.status === 'pending') throw new SQError('locked', 'You can not leave a mission that is completed or under review.');
    const m = mission(missionId);
    if (m && m.team && (p.steps || 0) > 0) {
      m.team.base = (m.team.base || 0) + p.steps; // keep the team's progress when someone leaves
    }
    s.parts = s.parts.filter((x) => x !== p);
    emit({ type: 'part', scope: 'user', userId, missionId });
    save();
    return { ok: true };
  }

  function activePart(userId, missionId, verify) {
    const u = requireUser(userId);
    const m = requireLiveMission(missionId);
    if (verify && m.verify !== verify) throw new SQError('wrong_type', 'This mission is verified differently.');
    let p = partOf(userId, missionId);
    if (!p) { accept(userId, missionId); p = partOf(userId, missionId); }
    if (p.status === 'completed') throw new SQError('done', 'You already completed this mission.');
    if (p.status === 'pending') throw new SQError('pending', 'Your proof is waiting for the host to review it.');
    return { u, m, p };
  }

  // Marks a participation as completed and hands out XP, a voucher and badges.
  function completePart(p, extra) {
    const m = mission(p.missionId);
    const u = user(p.userId);
    if (!m || !u || p.status === 'completed') return null;
    const before = levelInfo(u.xp);
    const badgesBefore = new Set(earnedBadges(u.id).map((b) => b.id));
    p.status = 'completed';
    p.completedAt = now();
    p.updatedAt = p.completedAt;
    p.xp = m.xp;
    if (extra) Object.assign(p, extra);
    u.xp += m.xp;
    u.lastActive = now();
    let voucher = null;
    const r = m.rewardId ? reward(m.rewardId) : null;
    if (r && (r.stock == null || r.stock > 0)) {
      if (r.stock != null) r.stock -= 1;
      voucher = { id: uid('v', rng), code: voucherCode(rng), userId: u.id, rewardId: r.id, missionId: m.id, issuedAt: now(), redeemedAt: null, status: 'active' };
      s.vouchers.push(voucher);
      p.voucherId = voucher.id;
    }
    const after = levelInfo(u.xp);
    const newBadges = earnedBadges(u.id).filter((b) => !badgesBefore.has(b.id)).map((b) => b.id);
    addFeed({ kind: 'complete', userId: u.id, missionId: m.id, xp: m.xp });
    if (after.level > before.level) addFeed({ kind: 'levelup', userId: u.id, level: after.level });
    emit({ type: 'part', scope: 'user', userId: u.id, missionId: m.id });
    if (voucher) emit({ type: 'voucher', scope: 'user', userId: u.id });
    return {
      missionId: m.id, missionTitle: m.title, category: m.category, xp: m.xp,
      levelBefore: before.level, level: after, voucher: voucher ? voucherView(voucher) : null,
      rewardOutOfStock: !!(r && !voucher), newBadges,
    };
  }

  function quiz(userId, missionId, answers) {
    const { m, p } = activePart(userId, missionId, 'quiz');
    const qs = m.quiz.questions;
    const results = qs.map((q, i) => Number(answers && answers[i]) === q.answer);
    const score = results.filter(Boolean).length;
    const passed = score >= m.quiz.pass;
    p.attempts = (p.attempts || 0) + 1;
    p.score = score;
    p.total = qs.length;
    p.updatedAt = now();
    let completion = null;
    if (passed) completion = completePart(p);
    else emit({ type: 'part', scope: 'user', userId, missionId });
    save();
    return { passed, score, total: qs.length, pass: m.quiz.pass, results, completion };
  }

  function steps(userId, missionId, count) {
    const { m, p } = activePart(userId, missionId, 'steps');
    count = Math.max(0, Math.min(200000, Math.round(Number(count) || 0)));
    if (count < (p.steps || 0)) count = p.steps; // step counts never go backwards
    const added = count - (p.steps || 0);
    p.steps = count;
    p.updatedAt = now();
    let completion = null;
    let teamCompletion = null;
    if (m.team) {
      if (added > 0 && rng() < 0.35) addFeed({ kind: 'team', userId, missionId, steps: added });
      if (!m.team.completedAt && teamTotal(m) >= m.team.goal) teamCompletion = completeTeam(m, userId);
      if (teamCompletion) completion = teamCompletion;
      emit({ type: 'mission', scope: 'all', missionId });
    } else if (count >= m.steps.target) {
      completion = completePart(p);
    }
    if (!completion) emit({ type: 'part', scope: 'user', userId, missionId });
    save();
    return {
      steps: p.steps, target: m.team ? m.team.goal : m.steps.target,
      teamTotal: m.team ? teamTotal(m) : null, done: !!completion, completion,
    };
  }

  function completeTeam(m, forUserId) {
    m.team.completedAt = now();
    const contributors = s.parts.filter((p) => p.missionId === m.id && (p.steps || 0) > 0 && p.status !== 'completed');
    let mine = null;
    const realIds = [];
    for (const p of contributors) {
      const res = completePart(p);
      if (p.userId === forUserId) mine = res;
      const u = user(p.userId);
      if (u && !u.sim) realIds.push(u.id);
    }
    const goalKm = Math.floor((m.team.goal * STEP_LENGTH_M) / 1000);
    const title = 'Team quest complete!';
    const body = `${s.hub.short} walked ${goalKm} km together. +${m.xp} XP for every contributor.`;
    inboxPush(realIds, title, body, { missionId: m.id });
    addFeed({ kind: 'teamdone', missionId: m.id });
    emit({ type: 'mission', scope: 'all', missionId: m.id, notify: { title, body, users: realIds } });
    return mine;
  }

  function normalizeCode(code) {
    return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  // Anything the in-app scanner reads goes through here: check-in codes, vouchers, hub links.
  function resolveScan(userId, text) {
    const raw = String(text || '').trim();
    const ck = raw.match(/^SQ1:CHECKIN:([^:]+):([A-Z0-9]+)$/i);
    if (ck) {
      const m = mission(ck[1]);
      if (!m) throw new SQError('no_mission', 'This check-in code belongs to a mission that no longer exists.');
      return { kind: 'checkin', missionId: m.id, code: ck[2].toUpperCase(), title: m.title };
    }
    if (/^https?:\/\//i.test(raw)) return { kind: 'url', url: raw };
    // A bare code: see if it matches any live check-in mission.
    const c = normalizeCode(raw);
    const m = s.missions.find((x) => x.verify === 'checkin' && x.status === 'live' && x.checkin && x.checkin.code === c);
    if (m) return { kind: 'checkin', missionId: m.id, code: c, title: m.title };
    throw new SQError('unknown_code', "That code isn't a SideQuest check-in code.");
  }

  function checkin(userId, missionId, code) {
    const { m, p } = activePart(userId, missionId, 'checkin');
    let c = String(code || '').trim();
    const full = c.match(/^SQ1:CHECKIN:([^:]+):([A-Z0-9]+)$/i);
    if (full) {
      if (full[1] !== m.id) throw new SQError('bad_code', 'That QR code belongs to a different mission.');
      c = full[2];
    }
    if (normalizeCode(c) !== m.checkin.code) throw new SQError('bad_code', "That code doesn't match this mission. Check the code at the venue.");
    p.attempts = (p.attempts || 0) + 1;
    const completion = completePart(p, { checkedInAt: now() });
    save();
    return { ok: true, completion };
  }

  function photo(userId, missionId, payload) {
    const { m, p } = activePart(userId, missionId, 'photo');
    const img = payload && payload.photo;
    if (!img || typeof img !== 'string') throw new SQError('no_photo', 'Add a photo first.');
    p.status = 'pending';
    p.photo = img;
    p.note = String((payload && payload.note) || '').slice(0, 280);
    p.submittedAt = now();
    p.updatedAt = now();
    p.feedback = null;
    p.attempts = (p.attempts || 0) + 1;
    addFeed({ kind: 'submit', userId, missionId });
    emit({ type: 'part', scope: 'user', userId, missionId });
    emit({ type: 'approval', scope: 'admin', missionId, notify: { title: 'New photo to review', body: `${firstName(user(userId).name)} sent proof for “${m.title}”`, admin: true } });
    save();
    return partView(p, true);
  }

  function updateProfile(userId, patch) {
    const u = requireUser(userId);
    if (patch.name) u.name = String(patch.name).trim().slice(0, 24) || u.name;
    if (patch.className != null) u.className = String(patch.className).trim().slice(0, 8);
    if (patch.avatar && patch.avatar.color) u.avatar = { color: patch.avatar.color, icon: patch.avatar.icon || u.avatar.icon };
    emit({ type: 'user', scope: 'user', userId });
    save();
    return { ok: true };
  }

  function deleteMe(userId) {
    const u = requireUser(userId);
    for (const p of s.parts.filter((x) => x.userId === userId)) {
      const m = mission(p.missionId);
      if (m && m.team && (p.steps || 0) > 0) m.team.base = (m.team.base || 0) + p.steps;
    }
    s.parts = s.parts.filter((p) => p.userId !== userId);
    s.vouchers = s.vouchers.filter((v) => v.userId !== userId);
    s.feed = s.feed.filter((f) => f.userId !== userId);
    s.users = s.users.filter((x) => x !== u);
    delete s.inbox[userId];
    for (const t of Object.keys(s.tokens)) if (s.tokens[t] === userId) delete s.tokens[t];
    emit({ type: 'user', scope: 'admin', userId, deleted: true });
    save();
    return { ok: true };
  }

  function markInboxRead(userId) {
    for (const n of s.inbox[userId] || []) n.read = true;
    save();
    return { ok: true };
  }

  function register(profile, device) {
    const name = String((profile && profile.name) || '').trim().slice(0, 24);
    const age = Math.round(Number(profile && profile.age));
    if (!name) throw new SQError('invalid', 'Tell us your first name.');
    if (!(age >= 8 && age <= 19)) throw new SQError('invalid', 'SideQuest is for ages 11–15. Please enter a valid age.');
    const needsConsent = age < 13;
    if (needsConsent && !/^\S+@\S+\.\S+$/.test(String(profile.parentEmail || ''))) {
      throw new SQError('invalid', "Under 13? Add a parent's email so they can approve your account.");
    }
    const u = {
      id: uid('u', rng), name, age,
      className: String(profile.className || '').trim().slice(0, 8),
      school: String(profile.school || '').trim().slice(0, 40) || 'Northvale School',
      avatar: profile.avatar && profile.avatar.color ? profile.avatar : { color: '#C6F432', icon: 'rocket' },
      xp: 0, sim: false, device: device || 'Android app', createdAt: now(), lastActive: now(),
      consent: needsConsent
        ? { required: true, status: 'pending', parentEmail: String(profile.parentEmail).trim(), requestedAt: now() }
        : { required: false, status: 'not_required' },
    };
    s.users.push(u);
    const token = uid('t', rng, 24);
    s.tokens[token] = u.id;
    inboxPush([u.id], `Welcome to SideQuest, ${firstName(name)}!`, needsConsent
      ? 'We sent your parent an approval request. You can explore missions while you wait.'
      : 'Pick a mission, do it in real life and collect real rewards.');
    addFeed({ kind: 'signup', userId: u.id });
    emit({ type: 'user', scope: 'admin', userId: u.id, notify: needsConsent ? { title: 'Parental consent requested', body: `${name} (${age}) is waiting for a parent to approve.`, admin: true } : null });
    save();
    return { userId: u.id, token };
  }

  function userForToken(token) {
    return token && s.tokens[token] && user(s.tokens[token]) ? s.tokens[token] : null;
  }

  // ---------- admin ----------
  function stats() {
    const t = now();
    const d7 = t - 7 * DAY, d14 = t - 14 * DAY;
    const comps = s.parts.filter((p) => p.status === 'completed');
    const c7 = comps.filter((p) => p.completedAt >= d7);
    const cPrev = comps.filter((p) => p.completedAt >= d14 && p.completedAt < d7);
    const activeIn = (from, to) => new Set(s.parts.filter((p) => (p.updatedAt || p.acceptedAt) >= from && (p.updatedAt || p.acceptedAt) < to).map((p) => p.userId)).size;
    const daily = [];
    for (let i = 13; i >= 0; i--) {
      const start = startOfDay(t - i * DAY);
      const end = start + DAY;
      const row = { day: start, mind: 0, body: 0, explore: 0 };
      for (const p of comps) {
        if (p.completedAt >= start && p.completedAt < end) {
          const m = mission(p.missionId);
          if (m) row[m.category]++;
        }
      }
      daily.push(row);
    }
    const byCat = { mind: 0, body: 0, explore: 0 };
    for (const p of c7) { const m = mission(p.missionId); if (m) byCat[m.category]++; }
    const issued7 = s.vouchers.filter((v) => v.issuedAt >= d7).length;
    const redeemed7 = s.vouchers.filter((v) => v.redeemedAt && v.redeemedAt >= d7).length;
    const redeemedPrev = s.vouchers.filter((v) => v.redeemedAt && v.redeemedAt >= d14 && v.redeemedAt < d7).length;
    const team = s.missions.find((m) => m.team && m.status === 'live');
    return {
      completions7: c7.length, completionsPrev7: cPrev.length,
      active7: activeIn(d7, t + 1), activePrev7: activeIn(d14, d7),
      xp7: c7.reduce((a, p) => a + (p.xp || 0), 0),
      issued7, redeemed7, redeemedPrev,
      pending: s.parts.filter((p) => p.status === 'pending').length,
      live: s.missions.filter((m) => m.status === 'live').length,
      users: s.users.length, realUsers: s.users.filter((u) => !u.sim).length,
      consentPending: s.users.filter((u) => u.consent && u.consent.status === 'pending').length,
      daily, byCat,
      team: team ? { id: team.id, title: team.title, goal: team.team.goal, total: teamTotal(team), km: Math.floor((teamTotal(team) * STEP_LENGTH_M) / 1000), goalKm: Math.floor((team.team.goal * STEP_LENGTH_M) / 1000), contributors: s.parts.filter((p) => p.missionId === team.id && (p.steps || 0) > 0).length } : null,
    };
  }

  function missionAdminView(m) {
    const counts = missionCounts(m);
    const parts = s.parts.filter((p) => p.missionId === m.id);
    const d7 = now() - 7 * DAY;
    const out = {
      ...m,
      host: hostView(host(m.hostId)),
      reward: m.rewardId ? rewardView(reward(m.rewardId)) : null,
      counts,
      completions7: parts.filter((p) => p.status === 'completed' && p.completedAt >= d7).length,
      rate: counts.joined ? counts.completed / counts.joined : 0,
      participants: parts
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, 40)
        .map((p) => { const u = user(p.userId); return { ...partView(p, false), user: u ? { id: u.id, name: u.name, className: u.className, avatar: u.avatar } : null }; }),
      checkinPayload: m.verify === 'checkin' ? `SQ1:CHECKIN:${m.id}:${m.checkin.code}` : null,
    };
    if (m.team) out.teamTotal = teamTotal(m);
    return out;
  }

  function adminView(extra = {}) {
    const online = new Set(extra.online || []);
    const board = leaderboard();
    const rankOf = new Map(board.map((r) => [r.userId, r]));
    return {
      hub: s.hub,
      settings: s.settings,
      now: now(),
      stats: stats(),
      missions: s.missions.slice().sort((a, b) => b.createdAt - a.createdAt).map(missionAdminView),
      approvals: s.parts
        .filter((p) => p.status === 'pending')
        .sort((a, b) => a.submittedAt - b.submittedAt)
        .map((p) => {
          const u = user(p.userId);
          const m = mission(p.missionId);
          return {
            ...partView(p, true),
            user: u ? { id: u.id, name: u.name, className: u.className, school: u.school, avatar: u.avatar, age: u.age } : null,
            mission: m ? { id: m.id, title: m.title, xp: m.xp, prompt: m.photo && m.photo.prompt, host: hostView(host(m.hostId)), reward: m.rewardId ? rewardView(reward(m.rewardId)) : null } : null,
          };
        }),
      rewards: s.rewards.map((r) => {
        const vs = s.vouchers.filter((v) => v.rewardId === r.id);
        return { ...rewardView(r), issued: vs.length, redeemed: vs.filter((v) => v.status === 'redeemed').length };
      }),
      vouchers: s.vouchers.slice().sort((a, b) => Math.max(b.issuedAt, b.redeemedAt || 0) - Math.max(a.issuedAt, a.redeemedAt || 0)).slice(0, 30).map((v) => {
        const u = user(v.userId);
        return { ...voucherView(v), user: u ? { id: u.id, name: u.name, className: u.className, avatar: u.avatar } : null };
      }),
      users: s.users.map((u) => {
        const r = rankOf.get(u.id);
        return {
          id: u.id, name: u.name, age: u.age, className: u.className, school: u.school, avatar: u.avatar, xp: u.xp,
          level: levelInfo(u.xp), sim: !!u.sim, device: u.device, createdAt: u.createdAt, lastActive: u.lastActive,
          consent: u.consent, stats: userStats(u.id), rank: r ? r.rank : null, xp7: r ? r.xp7 : 0, online: online.has(u.id),
          badges: earnedBadges(u.id).map((b) => b.id),
        };
      }),
      hosts: s.hosts.map((h) => {
        const ms = s.missions.filter((m) => m.hostId === h.id);
        const comps = s.parts.filter((p) => p.status === 'completed' && ms.some((m) => m.id === p.missionId)).length;
        const sponsored = s.rewards.filter((r) => r.sponsorId === h.id);
        const vouchers = s.vouchers.filter((v) => sponsored.some((r) => r.id === v.rewardId));
        return { ...hostView(h), missions: ms.length, live: ms.filter((m) => m.status === 'live').length, completions: comps, rewards: sponsored.length, issued: vouchers.length, redeemed: vouchers.filter((v) => v.status === 'redeemed').length };
      }),
      feed: s.feed.slice(0, 60).map((f) => feedView(f, true)),
      leaderboard: board.slice(0, 12),
    };
  }

  function sanitizeMissionInput(d, existing) {
    const m = existing ? { ...existing } : {};
    const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
    if (d.title != null) m.title = str(d.title, 70);
    if (d.summary != null) m.summary = str(d.summary, 140);
    if (d.description != null) m.description = str(d.description, 800);
    if (d.hostId != null) { if (!host(d.hostId)) throw new SQError('invalid', 'Pick a host.'); m.hostId = d.hostId; }
    if (d.category != null) { if (!CATEGORIES[d.category]) throw new SQError('invalid', 'Pick a category.'); m.category = d.category; }
    if (d.verify != null) { if (!VERIFY[d.verify]) throw new SQError('invalid', 'Pick how the mission is verified.'); m.verify = d.verify; }
    if (d.xp != null) m.xp = Math.max(10, Math.min(1000, Math.round(Number(d.xp) || 0)));
    if (d.rewardId !== undefined) m.rewardId = d.rewardId && reward(d.rewardId) ? d.rewardId : null;
    if (d.icon) m.icon = str(d.icon, 32);
    if (d.endsAt != null) m.endsAt = Number(d.endsAt) || null;
    if (!m.title) throw new SQError('invalid', 'Give the mission a title.');
    if (!m.hostId || !m.category || !m.verify) throw new SQError('invalid', 'Fill in host, category and verification.');
    if (m.verify === 'quiz') {
      const src = d.quiz || m.quiz || {};
      const questions = (src.questions || [])
        .map((q) => ({ q: str(q.q, 160), options: (q.options || []).map((o) => str(o, 80)).filter(Boolean), answer: Math.round(Number(q.answer) || 0) }))
        .filter((q) => q.q && q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length);
      if (!questions.length) throw new SQError('invalid', 'Add at least one quiz question with two answers.');
      m.quiz = { questions, pass: Math.max(1, Math.min(questions.length, Math.round(Number(src.pass) || questions.length))) };
    }
    if (m.verify === 'steps') {
      const team = d.team !== undefined ? d.team : m.team;
      if (team && (team === true || team.goal)) {
        const goal = Math.max(10000, Math.round(Number((team && team.goal) || (d.steps && d.steps.target) || 100000)));
        m.team = { goal, base: (m.team && m.team.base) || 0, completedAt: (m.team && m.team.completedAt) || null };
        m.steps = null;
      } else {
        const target = Math.max(500, Math.min(50000, Math.round(Number((d.steps && d.steps.target) || (m.steps && m.steps.target) || 6000))));
        m.steps = { target };
        m.team = null;
      }
    } else {
      m.team = null;
    }
    if (m.verify === 'checkin') {
      const src = d.checkin || m.checkin || {};
      m.checkin = { code: (m.checkin && m.checkin.code) || makeCode(6, rng), place: str(src.place, 80) || 'At the venue', when: str(src.when, 60) };
    }
    if (m.verify === 'photo') {
      const src = d.photo || m.photo || {};
      m.photo = { prompt: str(src.prompt, 120) || 'Photo that shows you completed the mission' };
    }
    return m;
  }

  function announce(m) {
    const h = host(m.hostId);
    const r = m.rewardId ? reward(m.rewardId) : null;
    const title = `New quest from ${h ? h.name : 'your hub'}`;
    const body = `${m.title} · +${m.xp} XP${r ? ' · ' + r.title : ''}`;
    inboxPush('all', title, body, { missionId: m.id });
    addFeed({ kind: 'publish', missionId: m.id, hostId: m.hostId });
    return { title, body, missionId: m.id };
  }

  function createMission(d) {
    const m = sanitizeMissionInput(d || {}, null);
    m.id = uid('m', rng);
    m.createdAt = now();
    m.status = d.status === 'draft' ? 'draft' : 'live';
    if (!m.endsAt) m.endsAt = now() + 7 * DAY;
    if (!m.icon) m.icon = CATEGORIES[m.category].icon;
    if (!m.summary) m.summary = m.description ? m.description.slice(0, 120) : '';
    if (!m.description) m.description = m.summary;
    s.missions.push(m);
    const notify = m.status === 'live' ? announce(m) : null;
    emit({ type: 'mission', scope: 'all', missionId: m.id, notify });
    save();
    return missionAdminView(m);
  }

  function updateMission(id, d) {
    const old = mission(id);
    if (!old) throw new SQError('no_mission', 'Mission not found.');
    const m = sanitizeMissionInput(d || {}, old);
    Object.assign(old, m);
    emit({ type: 'mission', scope: 'all', missionId: id });
    save();
    return missionAdminView(old);
  }

  function setMissionStatus(id, status) {
    const m = mission(id);
    if (!m) throw new SQError('no_mission', 'Mission not found.');
    if (!['live', 'draft', 'ended'].includes(status)) throw new SQError('invalid', 'Unknown status.');
    const wasLive = m.status === 'live';
    m.status = status;
    if (status === 'live' && m.endsAt < now()) m.endsAt = now() + 7 * DAY;
    const notify = status === 'live' && !wasLive ? announce(m) : null;
    emit({ type: 'mission', scope: 'all', missionId: id, notify });
    save();
    return missionAdminView(m);
  }

  function deleteMission(id) {
    s.missions = s.missions.filter((m) => m.id !== id);
    s.parts = s.parts.filter((p) => p.missionId !== id);
    s.feed = s.feed.filter((f) => f.missionId !== id);
    emit({ type: 'mission', scope: 'all', missionId: id, deleted: true });
    save();
    return { ok: true };
  }

  function review(partId, approve, feedback) {
    const p = byId(s.parts, partId);
    if (!p) throw new SQError('not_found', 'That submission is gone.');
    if (p.status !== 'pending') throw new SQError('reviewed', 'This submission was already reviewed.');
    const m = mission(p.missionId);
    const u = user(p.userId);
    p.reviewedAt = now();
    p.feedback = String(feedback || '').slice(0, 200) || null;
    if (approve) {
      const completion = completePart(p);
      if (u && !u.sim) {
        const title = 'Mission approved!';
        const body = `${m.title}: +${m.xp} XP${completion && completion.voucher ? ' and a reward in your wallet' : ''}.`;
        inboxPush([u.id], title, body, { missionId: m.id });
        emit({ type: 'review', scope: 'user', userId: u.id, missionId: m.id, approved: true, completion, notify: { title, body } });
      }
      addFeed({ kind: 'approve', userId: p.userId, missionId: p.missionId });
      save();
      return { ok: true, approved: true, completion };
    }
    p.status = 'active';
    p.rejectedAt = now();
    if (u && !u.sim) {
      const title = 'Your photo needs another try';
      const body = p.feedback || `The host couldn't approve your proof for “${m.title}”. Try a clearer photo.`;
      inboxPush([u.id], title, body, { missionId: m.id });
      emit({ type: 'review', scope: 'user', userId: u.id, missionId: m.id, approved: false, notify: { title, body } });
    }
    emit({ type: 'part', scope: 'user', userId: p.userId, missionId: p.missionId });
    save();
    return { ok: true, approved: false };
  }

  function createReward(d) {
    const sponsor = host(d.sponsorId);
    if (!sponsor) throw new SQError('invalid', 'Pick a sponsor.');
    const title = String(d.title || '').trim().slice(0, 60);
    if (!title) throw new SQError('invalid', 'Name the reward.');
    const r = { id: uid('r', rng), title, sponsorId: sponsor.id, kind: d.kind || 'treat', stock: d.stock === '' || d.stock == null ? null : Math.max(0, Math.round(Number(d.stock))), detail: String(d.detail || '').slice(0, 140) };
    s.rewards.push(r);
    emit({ type: 'reward', scope: 'admin' });
    save();
    return rewardView(r);
  }

  function updateReward(id, d) {
    const r = reward(id);
    if (!r) throw new SQError('not_found', 'Reward not found.');
    if (d.title) r.title = String(d.title).slice(0, 60);
    if (d.detail != null) r.detail = String(d.detail).slice(0, 140);
    if (d.stock !== undefined) r.stock = d.stock === null || d.stock === '' ? null : Math.max(0, Math.round(Number(d.stock)));
    emit({ type: 'reward', scope: 'all' });
    save();
    return rewardView(r);
  }

  function voucherByCode(code) {
    let c = String(code || '').trim();
    const m = c.match(/^SQ1:VOUCHER:(.+)$/i);
    if (m) c = m[1];
    c = normalizeCode(c);
    return s.vouchers.find((v) => normalizeCode(v.code) === c) || null;
  }

  function findVoucher(code) {
    const v = voucherByCode(code);
    if (!v) throw new SQError('not_found', 'No voucher with that code.');
    const u = user(v.userId);
    return { ...voucherView(v), user: u ? { id: u.id, name: u.name, className: u.className, avatar: u.avatar, age: u.age } : null };
  }

  function redeemVoucher(code) {
    const v = voucherByCode(code);
    if (!v) throw new SQError('not_found', 'No voucher with that code.');
    if (v.status === 'redeemed') throw new SQError('redeemed', 'This voucher was already redeemed.');
    v.status = 'redeemed';
    v.redeemedAt = now();
    const r = reward(v.rewardId);
    const sponsor = r ? host(r.sponsorId) : null;
    addFeed({ kind: 'redeem', userId: v.userId, rewardId: v.rewardId });
    const u = user(v.userId);
    if (u && !u.sim) {
      const title = 'Reward redeemed';
      const body = `${r ? r.title : 'Your reward'} at ${sponsor ? sponsor.name : 'the sponsor'}. Enjoy!`;
      inboxPush([u.id], title, body);
      emit({ type: 'voucher', scope: 'user', userId: u.id, notify: { title, body } });
    } else {
      emit({ type: 'voucher', scope: 'user', userId: v.userId });
    }
    save();
    return findVoucher(v.code);
  }

  function approveConsent(userId) {
    const u = requireUser(userId);
    u.consent = { ...u.consent, status: 'approved', approvedAt: now() };
    const title = 'Parent approval received';
    const body = 'Your account is fully active. Go join a mission!';
    if (!u.sim) inboxPush([u.id], title, body);
    emit({ type: 'user', scope: 'user', userId, notify: u.sim ? null : { title, body } });
    save();
    return { ok: true };
  }

  function updateSettings(patch) {
    if (patch.hubName) { s.hub.name = String(patch.hubName).trim().slice(0, 48) || s.hub.name; s.hub.short = s.hub.name.split(/\s+/)[0]; }
    if (patch.simulator != null) s.settings.simulator = !!patch.simulator;
    if (patch.simSpeed != null) s.settings.simSpeed = Math.max(0.25, Math.min(4, Number(patch.simSpeed) || 1));
    emit({ type: 'settings', scope: 'all' });
    save();
    return s.settings;
  }

  function resetDemo() {
    const keepReal = s.users.filter((u) => !u.sim);
    const tokens = s.tokens;
    const settings = s.settings;
    s = createSeed(now(), Math.floor(rng() * 1e6) + 1);
    s.settings = settings;
    // Keep real phones signed in so a reset doesn't break a live demo.
    for (const u of keepReal) { u.xp = 0; s.users.push(u); }
    s.tokens = Object.fromEntries(Object.entries(tokens).filter(([, id]) => keepReal.some((u) => u.id === id)));
    emit({ type: 'reset', scope: 'all' });
    save();
    return { ok: true };
  }

  // ---------- simulator: makes the municipality feel alive during a demo ----------
  function simTick() {
    const sims = s.users.filter((u) => u.sim && (!u.consent || u.consent.status !== 'pending'));
    const live = s.missions.filter((m) => m.status === 'live' && (!m.endsAt || m.endsAt > now()));
    if (!sims.length || !live.length) return null;
    const r = rng();
    const u = pick(sims, rng);
    if (r < 0.46) {
      const options = live.filter((m) => !m.team && m.verify !== 'photo' && !(partOf(u.id, m.id) && partOf(u.id, m.id).status === 'completed'));
      if (!options.length) return null;
      const m = pick(options, rng);
      let p = partOf(u.id, m.id);
      if (!p) { p = { id: uid('p', rng), userId: u.id, missionId: m.id, status: 'active', acceptedAt: now() - randInt(10, 240, rng) * MIN, steps: 0, attempts: 0 }; s.parts.push(p); }
      const extra = { attempts: (p.attempts || 0) + 1 };
      if (m.verify === 'quiz') { extra.total = m.quiz.questions.length; extra.score = Math.max(m.quiz.pass, extra.total - randInt(0, 1, rng)); }
      if (m.verify === 'steps') extra.steps = m.steps.target + randInt(40, 2200, rng);
      completePart(p, extra);
    } else if (r < 0.58) {
      if (s.parts.filter((p) => p.status === 'pending').length >= 6) return null;
      const options = live.filter((m) => m.verify === 'photo' && !partOf(u.id, m.id));
      if (!options.length) return null;
      const m = pick(options, rng);
      const img = m.id === 'm-gym' ? SIM_PHOTOS.gym : m.id === 'm-cleanup' ? SIM_PHOTOS.litter : m.id === 'm-review' ? SIM_PHOTOS.review : SIM_PHOTOS.maker;
      const p = { id: uid('p', rng), userId: u.id, missionId: m.id, status: 'pending', acceptedAt: now() - randInt(30, 300, rng) * MIN, submittedAt: now(), updatedAt: now(), photo: img, note: pick(['Done! Here is my proof', 'Finished this afternoon', 'That was fun', ''], rng), attempts: 1 };
      s.parts.push(p);
      addFeed({ kind: 'submit', userId: u.id, missionId: m.id });
      emit({ type: 'approval', scope: 'admin', missionId: m.id });
    } else if (r < 0.82) {
      const m = live.find((x) => x.team && !x.team.completedAt);
      if (!m) return null;
      let p = partOf(u.id, m.id);
      if (!p) { p = { id: uid('p', rng), userId: u.id, missionId: m.id, status: 'active', acceptedAt: now(), steps: 0, attempts: 0 }; s.parts.push(p); }
      const add = randInt(600, 2600, rng);
      // Leave the final stretch of the team goal to real people.
      if (teamTotal(m) + add > m.team.goal * 0.96) return null;
      p.steps = (p.steps || 0) + add;
      p.updatedAt = now();
      if (rng() < 0.5) addFeed({ kind: 'team', userId: u.id, missionId: m.id, steps: add });
      emit({ type: 'mission', scope: 'all', missionId: m.id });
    } else if (r < 0.93) {
      const vs = s.vouchers.filter((v) => v.status === 'active' && user(v.userId) && user(v.userId).sim);
      if (!vs.length) return null;
      redeemVoucher(pick(vs, rng).code);
    } else {
      const options = live.filter((m) => !partOf(u.id, m.id) && !m.team);
      if (!options.length) return null;
      const m = pick(options, rng);
      s.parts.push({ id: uid('p', rng), userId: u.id, missionId: m.id, status: 'active', acceptedAt: now(), updatedAt: now(), steps: 0, attempts: 0 });
      addFeed({ kind: 'join', userId: u.id, missionId: m.id });
    }
    u.lastActive = now();
    save();
    return { ok: true };
  }

  const api = {
    // student
    me, accept, leave, quiz, steps, checkin, photo, updateProfile, deleteMe, markInboxRead, resolveScan, register, userForToken,
    // admin
    adminView, createMission, updateMission, setMissionStatus, deleteMission, review, createReward, updateReward,
    findVoucher, redeemVoucher, approveConsent, updateSettings, resetDemo, simTick,
    // plumbing
    getState: () => s,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
  return api;
}
