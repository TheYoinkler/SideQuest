import { createStore } from '../src/core/store.js';

let t = Date.now();
const store = createStore({ now: () => t, seed: 7 });
const events = [];
store.subscribe((e) => events.push(e.type));

const a0 = store.adminView();
console.log('missions', a0.missions.length, 'users', a0.users.length, 'approvals', a0.approvals.length, 'feed', a0.feed.length);
console.log('stats', JSON.stringify({ c7: a0.stats.completions7, prev: a0.stats.completionsPrev7, active7: a0.stats.active7, redeemed7: a0.stats.redeemed7, team: a0.stats.team }));
console.log('daily', a0.stats.daily.map((d) => d.mind + d.body + d.explore).join(','));

// A teenager signs up and plays through every verification type.
const { userId, token } = store.register({ name: 'Test Kid', age: 14, className: '8B', school: 'Northvale School' }, 'Android app');
console.log('registered', userId, store.userForToken(token) === userId);
const quiz = store.quiz(userId, 'm-alice', [0, 1, 1, 1]);
console.log('quiz', quiz.passed, quiz.score, 'xp', quiz.completion.xp, 'voucher', quiz.completion.voucher && quiz.completion.voucher.code, 'badges', quiz.completion.newBadges);
store.accept(userId, 'm-walk');
console.log('steps partial', store.steps(userId, 'm-walk', 2500).done);
console.log('steps done', store.steps(userId, 'm-walk', 6100).done);
const code = store.getState().missions.find((m) => m.id === 'm-falcons').checkin.code;
try { store.checkin(userId, 'm-falcons', 'WRONG1'); } catch (e) { console.log('bad code ->', e.code); }
console.log('checkin', store.checkin(userId, 'm-falcons', `SQ1:CHECKIN:m-falcons:${code}`).ok);
console.log('scan', JSON.stringify(store.resolveScan(userId, code)));
store.photo(userId, 'm-cleanup', { photo: 'data:image/png;base64,AAA', note: 'bag!' });
const pendingId = store.adminView().approvals.find((p) => p.user.id === userId).id;
const rev = store.review(pendingId, true, 'Great job');
console.log('approved', rev.approved, rev.completion.xp, rev.completion.voucher && rev.completion.voucher.reward.title);
const teamRes = store.steps(userId, 'm-team', 3000);
console.log('team contribution', teamRes.teamTotal, '/', teamRes.target);

const me = store.me(userId);
console.log('me level', me.user.level.level, me.user.level.title, 'xp', me.user.xp, 'badges', me.user.badges.map((b) => b.id).join(','), 'vouchers', me.vouchers.length, 'rank', me.leaderboard.me.rank);
const v = me.vouchers[0];
console.log('redeem', store.redeemVoucher(v.code).status);
try { store.redeemVoucher(v.code); } catch (e) { console.log('double redeem ->', e.code); }
console.log('inbox', me.inbox.length, me.inbox[0] && me.inbox[0].title);

// Under-13 consent flow.
try { store.register({ name: 'Young', age: 11 }); } catch (e) { console.log('needs parent email ->', e.code); }
const y = store.register({ name: 'Young', age: 11, parentEmail: 'p@example.com', className: '5A' });
try { store.accept(y.userId, 'm-alice'); } catch (e) { console.log('consent blocked ->', e.code); }
store.approveConsent(y.userId);
console.log('after consent accept', store.accept(y.userId, 'm-alice').status);

// Admin creates a mission of each type.
const qm = store.createMission({ title: 'New quiz', hostId: 'h-library', category: 'mind', verify: 'quiz', xp: 90, quiz: { pass: 1, questions: [{ q: 'Q?', options: ['a', 'b'], answer: 1 }] } });
const tm = store.createMission({ title: 'Team', hostId: 'h-muni', category: 'body', verify: 'steps', xp: 90, team: { goal: 20000 } });
const cm = store.createMission({ title: 'Visit', hostId: 'h-muni', category: 'explore', verify: 'checkin', xp: 90, checkin: { place: 'Town hall' } });
console.log('created', qm.id, tm.team.goal, cm.checkinPayload);
console.log('team instant complete', store.steps(userId, tm.id, 25000).done);

// Simulator.
for (let i = 0; i < 300; i++) { t += 9000; store.simTick(); }
const a1 = store.adminView();
console.log('after sim: completions7', a1.stats.completions7, 'pending', a1.stats.pending, 'team', a1.stats.team.total, '/', a1.stats.team.goal, 'feed', a1.feed.length);
console.log('events', events.length, [...new Set(events)].join(','));
store.deleteMe(userId);
console.log('deleted', store.adminView().users.some((u) => u.id === userId) === false);
store.resetDemo();
console.log('reset ok', store.adminView().missions.length);
const json = JSON.stringify(store.getState());
console.log('state size KB', Math.round(json.length / 1024));
