// Seed data: a believable municipality with hosts, sponsors, missions and three weeks of history.
// Everything is fictional. Generated deterministically from a seed so demos look the same each time.

import { DAY, HOUR, MIN, mulberry32, uid, makeCode, pick, randInt, startOfDay } from './util.js';
import { AVATAR_COLORS, AVATAR_ICONS } from './model.js';

const svg = (body, w = 640, h = 480) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`);

// Illustrated stand-ins for photos that simulated students "upload". No real people.
export const SIM_PHOTOS = {
  gym: svg(`<rect width="640" height="480" fill="#7a5b43"/><rect y="0" width="640" height="480" fill="#6b4f3a" opacity=".35"/>
    <g transform="rotate(-6 320 240)"><rect x="150" y="110" width="340" height="230" rx="14" fill="#f4efe4"/>
    <rect x="150" y="110" width="340" height="54" rx="14" fill="#ef4444"/><rect x="150" y="150" width="340" height="14" fill="#ef4444"/>
    <text x="172" y="146" font-family="Arial" font-weight="700" font-size="24" fill="#fff">PULSE GYM</text>
    <text x="172" y="200" font-family="Arial" font-size="18" fill="#333">Teen Strength Basics</text>
    <g stroke="#999" stroke-width="2"><line x1="172" y1="236" x2="330" y2="236"/><line x1="172" y1="270" x2="330" y2="270"/><line x1="172" y1="304" x2="300" y2="304"/></g>
    <g transform="rotate(14 410 262)"><circle cx="410" cy="262" r="52" fill="none" stroke="#1d4ed8" stroke-width="6" opacity=".85"/>
    <text x="410" y="256" text-anchor="middle" font-family="Arial" font-weight="700" font-size="16" fill="#1d4ed8" opacity=".85">COACH</text>
    <text x="410" y="280" text-anchor="middle" font-family="Arial" font-weight="700" font-size="16" fill="#1d4ed8" opacity=".85">APPROVED</text></g></g>`),
  litter: svg(`<rect width="640" height="480" fill="#9ccf6e"/><rect width="640" height="190" fill="#bfe3f5"/>
    <ellipse cx="120" cy="190" rx="160" ry="60" fill="#5ea24a"/><ellipse cx="520" cy="196" rx="190" ry="70" fill="#4f9440"/>
    <rect x="390" y="170" width="120" height="200" rx="10" fill="#3f5a4b"/><rect x="380" y="160" width="140" height="26" rx="8" fill="#2f463a"/>
    <path d="M190 380 C150 300 170 230 240 220 C250 196 300 196 310 222 C380 236 390 310 350 380 Z" fill="#1f2328"/>
    <path d="M250 222 l18 -30 l16 30" fill="none" stroke="#1f2328" stroke-width="10" stroke-linecap="round"/>
    <path d="M220 300 q40 -20 90 0" stroke="#3a3f46" stroke-width="6" fill="none"/>
    <rect x="0" y="390" width="640" height="90" fill="#86bd5c"/>`),
  review: svg(`<rect width="640" height="480" fill="#c9b79c"/><g transform="rotate(3 320 240)">
    <rect x="140" y="40" width="360" height="420" fill="#fdfcf7"/><line x1="190" y1="40" x2="190" y2="460" stroke="#f3a3a3" stroke-width="2"/>
    <g stroke="#bcd3ea" stroke-width="1.5">${Array.from({ length: 13 }, (_, i) => `<line x1="140" y1="${100 + i * 26}" x2="500" y2="${100 + i * 26}"/>`).join('')}</g>
    <text x="205" y="88" font-family="Georgia" font-style="italic" font-size="22" fill="#223">My book review</text>
    <g stroke="#2d3a66" stroke-width="2.2" fill="none" stroke-linecap="round">${Array.from({ length: 11 }, (_, i) => {
      const y = 120 + i * 26; const w = 200 + ((i * 53) % 90);
      return `<path d="M205 ${y} q 20 -8 40 0 t 40 0 t 40 0 t 40 0 t ${w - 160} 0"/>`;
    }).join('')}</g></g>`),
  maker: svg(`<rect width="640" height="480" fill="#d9dde3"/><rect x="0" y="330" width="640" height="150" fill="#b8a48c"/>
    <rect x="200" y="150" width="240" height="190" rx="10" fill="#2b2f36"/><rect x="225" y="175" width="190" height="130" fill="#11151a"/>
    <path d="M280 300 l40 -70 l40 70 z" fill="#ff7a50"/><rect x="300" y="200" width="40" height="8" fill="#c6f432"/>`),
};

const HOSTS = [
  { id: 'h-muni', name: 'Northvale Municipality', type: 'municipality', color: '#0EA5A4', role: 'operator' },
  { id: 'h-school', name: 'Northvale School', type: 'school', color: '#3B82F6' },
  { id: 'h-library', name: 'City Library', type: 'library', color: '#8B5CF6' },
  { id: 'h-falcons', name: 'Falcons Sports Club', type: 'club', color: '#F97316' },
  { id: 'h-gym', name: 'Pulse Gym', type: 'gym', color: '#EF4444' },
  { id: 'h-cinema', name: 'Starlight Cinema', type: 'business', color: '#EC4899', role: 'sponsor' },
  { id: 'h-cafe', name: 'Bean & Book Café', type: 'business', color: '#D97706', role: 'sponsor' },
];

const REWARDS = [
  { id: 'r-cinema', title: 'Free cinema ticket', sponsorId: 'h-cinema', kind: 'ticket', stock: 24, detail: 'One 2D screening of your choice, any weekday.' },
  { id: 'r-cocoa', title: 'Free hot chocolate', sponsorId: 'h-cafe', kind: 'treat', stock: 40, detail: 'Any size, with or without cream.' },
  { id: 'r-falcons', title: '1 month free training', sponsorId: 'h-falcons', kind: 'trial', stock: 15, detail: 'Football, floorball or athletics. Gear can be borrowed.' },
  { id: 'r-gym', title: '2 free teen sessions', sponsorId: 'h-gym', kind: 'trial', stock: 25, detail: 'Coach-led sessions for ages 13–17.' },
  { id: 'r-print', title: '3D-print credit', sponsorId: 'h-library', kind: 'credit', stock: 12, detail: 'Print one small model in the Makerspace.' },
  { id: 'r-credit', title: 'School effort mark', sponsorId: 'h-school', kind: 'credit', stock: null, detail: 'Counts toward your term effort score.' },
];

function missions(now, rng) {
  const days = (n) => now + n * DAY;
  return [
    {
      id: 'm-alice', title: 'Down the Rabbit Hole', hostId: 'h-library', category: 'mind', verify: 'quiz', xp: 150, rewardId: 'r-cocoa',
      summary: "Read chapters 1–2 of Alice's Adventures in Wonderland, then ace the quiz.",
      description: 'Borrow the book (or the free e-book) from City Library and read the first two chapters. Then answer four quick questions in the app. Get 3 of 4 right to complete the quest.',
      icon: 'book-open', createdAt: days(-5) - 3 * HOUR, endsAt: days(9),
      quiz: {
        pass: 3,
        questions: [
          { q: 'What does Alice follow down the hole?', options: ['A white rabbit', 'A black cat', 'A talking caterpillar', 'A playing card'], answer: 0 },
          { q: 'What is written on the little bottle Alice finds?', options: ['EAT ME', 'DRINK ME', 'OPEN ME', 'TRY ME'], answer: 1 },
          { q: 'What happens to Alice after she drinks from it?', options: ['She grows very tall', 'She shrinks', 'She falls asleep', 'She turns invisible'], answer: 1 },
          { q: 'At the end of chapter 2, what is Alice swimming in?', options: ['The sea', 'A pool of her own tears', 'A bathtub', "The Queen's fountain"], answer: 1 },
        ],
      },
    },
    {
      id: 'm-space', title: 'Science Week: Solar System Sprint', hostId: 'h-school', category: 'mind', verify: 'quiz', xp: 120, rewardId: 'r-credit',
      summary: 'Follow the Science Week poster trail in the school corridor and answer five questions.',
      description: 'The poster trail runs from the library to the science wing. Read all eight posters, then take the quiz. You need 4 of 5 to pass, and you can retry.',
      icon: 'orbit', createdAt: days(-2) - 5 * HOUR, endsAt: days(5),
      quiz: {
        pass: 4,
        questions: [
          { q: 'Which is the largest planet in our solar system?', options: ['Saturn', 'Jupiter', 'Neptune', 'Earth'], answer: 1 },
          { q: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mercury', 'Mars', 'Uranus'], answer: 2 },
          { q: 'Roughly how long does sunlight take to reach Earth?', options: ['8 seconds', '8 minutes', '8 hours', '8 days'], answer: 1 },
          { q: 'Which planet has the most famous ring system?', options: ['Saturn', 'Mars', 'Jupiter', 'Venus'], answer: 0 },
          { q: 'What is the closest star to Earth?', options: ['Polaris', 'Sirius', 'Proxima Centauri', 'The Sun'], answer: 3 },
        ],
      },
    },
    {
      id: 'm-walk', title: 'Walk-to-School Week', hostId: 'h-muni', category: 'body', verify: 'steps', xp: 100, rewardId: null,
      summary: 'Leave the bus at home and hit 6,000 steps today.',
      description: "Walk or cycle to school and keep moving. Your phone's step sensor counts automatically from the moment you accept. Reach 6,000 steps to complete the quest.",
      icon: 'footprints', createdAt: days(-1) - 7 * HOUR, endsAt: days(6), steps: { target: 6000 },
    },
    {
      id: 'm-team', title: 'Team Quest: Northvale Walks 500 km', hostId: 'h-muni', category: 'body', verify: 'steps', xp: 250, rewardId: null,
      summary: 'Every step anyone takes counts. Reach 500 km together by Sunday.',
      description: 'A team quest for the whole municipality. Join, carry your phone, and your steps are added to the shared total. If Northvale reaches 650,000 steps (about 500 km) everyone who contributed earns 250 XP and the Team Player badge.',
      icon: 'users', createdAt: days(-6), endsAt: days(4), team: { goal: 650000, base: 0 },
    },
    {
      id: 'm-falcons', title: 'Try a Falcons Open Training', hostId: 'h-falcons', category: 'body', verify: 'checkin', xp: 200, rewardId: 'r-falcons',
      summary: "Drop in to Wednesday's open football training and check in at the pitch.",
      description: 'Wednesdays 17:00 at Northvale Field. No experience needed, boots can be borrowed. Scan the QR code on the coach\'s clipboard to check in.',
      icon: 'trophy', createdAt: days(-3) - 2 * HOUR, endsAt: days(8), checkin: { code: makeCode(6, rng), place: 'Northvale Field, pitch 2', when: 'Wednesdays 17:00–18:30' },
    },
    {
      id: 'm-maker', title: 'Library Lates: Makerspace Night', hostId: 'h-library', category: 'explore', verify: 'checkin', xp: 150, rewardId: 'r-print',
      summary: 'Build something with the 3D printers and laser cutter. Check in at the desk.',
      description: 'Thursday 18:00–20:00 in the City Library Makerspace, 2nd floor. Staff help you design and print a small model. Scan the check-in code at the makerspace desk.',
      icon: 'cpu', createdAt: days(-4), endsAt: days(3), checkin: { code: makeCode(6, rng), place: 'City Library, Makerspace (2nd floor)', when: 'Thursdays 18:00–20:00' },
    },
    {
      id: 'm-gym', title: 'Teen Strength Basics', hostId: 'h-gym', category: 'body', verify: 'photo', xp: 200, rewardId: 'r-gym',
      summary: 'Join a free 45-minute intro session with a Pulse coach.',
      description: 'Book any intro slot at the front desk. After the session your coach stamps your session card. Upload a photo of the stamped card — the gym approves it.',
      icon: 'dumbbell', createdAt: days(-6), endsAt: days(12), photo: { prompt: 'Photo of your stamped session card' },
    },
    {
      id: 'm-cleanup', title: 'Park Clean-up Hero', hostId: 'h-muni', category: 'explore', verify: 'photo', xp: 175, rewardId: 'r-cinema',
      summary: 'Fill one bag of litter in any Northvale park.',
      description: 'Pick up a free litter-picking kit at the library or school reception. Fill one bag in any park and upload a photo of the full bag next to a bin. The municipality approves it.',
      icon: 'trees', createdAt: days(-2), endsAt: days(10), photo: { prompt: 'Photo of your full bag next to a bin' },
    },
    {
      id: 'm-review', title: 'Write a Book Review', hostId: 'h-school', category: 'mind', verify: 'photo', xp: 160, rewardId: 'r-credit',
      summary: 'Write a half-page review of a book you finished this month.',
      description: 'Any book counts — novels, comics, non-fiction. Write by hand or print it. Upload a photo of your review and your teacher approves it.',
      icon: 'pen-line', createdAt: days(-8), endsAt: days(7), photo: { prompt: 'Photo of your written review' },
    },
    {
      id: 'm-arthall', title: 'Culture Trail: Youth Art Hall', hostId: 'h-muni', category: 'explore', verify: 'checkin', xp: 120, rewardId: 'r-cocoa',
      summary: 'Visit the free youth exhibition and check in at the entrance.',
      description: 'The Northvale Art Hall shows work by local students this month. Entry is free. Scan the code by the entrance to check in.',
      icon: 'palette', createdAt: days(-1) - 2 * HOUR, endsAt: days(14), checkin: { code: makeCode(6, rng), place: 'Northvale Art Hall, main entrance', when: 'Tue–Sun 11:00–18:00' },
    },
    // Ended missions give the history and charts something to stand on.
    {
      id: 'm-bingo', title: 'Autumn Reading Bingo', hostId: 'h-library', category: 'mind', verify: 'quiz', xp: 140, rewardId: 'r-cocoa', status: 'ended',
      summary: 'Read three books from the autumn shelf.', description: 'Ended.', icon: 'grid-3x3', createdAt: days(-30), endsAt: days(-9),
      quiz: { pass: 1, questions: [{ q: 'Which shelf were the bingo books on?', options: ['Autumn shelf', 'Summer shelf'], answer: 0 }] },
    },
    {
      id: 'm-funrun', title: 'Halloween Fun Run', hostId: 'h-falcons', category: 'body', verify: 'steps', xp: 120, rewardId: null, status: 'ended',
      summary: '8,000 steps on Halloween weekend.', description: 'Ended.', icon: 'ghost', createdAt: days(-28), endsAt: days(-12), steps: { target: 8000 },
    },
    {
      id: 'm-museum', title: 'Science Museum Visit', hostId: 'h-school', category: 'explore', verify: 'checkin', xp: 130, rewardId: 'r-credit', status: 'ended',
      summary: 'Visit the science museum with your class.', description: 'Ended.', icon: 'flask-conical', createdAt: days(-26), endsAt: days(-7),
      checkin: { code: makeCode(6, rng), place: 'Science Museum', when: 'Class trip' },
    },
  ].map((m) => ({ status: 'live', cover: null, spots: null, ...m }));
}

const STUDENTS = [
  ['Maja', '8B', 14], ['Elsa', '8B', 14], ['Omar', '9A', 15], ['Linnea', '7A', 13], ['Noah', '8A', 14], ['Alva', '6B', 12],
  ['Hugo', '9B', 15], ['Sara', '7B', 13], ['Ali', '8B', 14], ['Wilma', '6A', 12], ['Liam', '9A', 15], ['Ebba', '7A', 13],
  ['Elias', '8A', 14], ['Nora', '9B', 15], ['Leo', '7B', 13], ['Saga', '6A', 12], ['Yusuf', '8A', 14], ['Ella', '9A', 15],
  ['Theo', '6B', 12], ['Alice', '7A', 13], ['Ahmed', '9B', 15], ['Freja', '8B', 14], ['Oscar', '7B', 13], ['Astrid', '9A', 15],
  ['Malik', '6A', 12], ['Lova', '5A', 11],
];

export function createSeed(now, seed = 7) {
  const rng = mulberry32(seed);
  const state = {
    v: 3,
    hub: { id: 'hub-' + uid('', rng, 6), name: 'Northvale Municipality', short: 'Northvale', createdAt: now - 30 * DAY },
    settings: { simulator: true, simSpeed: 1 },
    hosts: HOSTS.map((h) => ({ ...h })),
    rewards: REWARDS.map((r) => ({ ...r })),
    missions: missions(now, rng),
    users: [],
    parts: [],
    vouchers: [],
    feed: [],
    inbox: {},
    tokens: {},
  };

  STUDENTS.forEach(([name, className, age], i) => {
    const consentNeeded = age < 13;
    state.users.push({
      id: 'u-' + name.toLowerCase(),
      name,
      age,
      className,
      school: i % 4 === 3 ? 'Riverside School' : 'Northvale School',
      avatar: { color: AVATAR_COLORS[i % AVATAR_COLORS.length], icon: AVATAR_ICONS[(i * 5) % AVATAR_ICONS.length] },
      xp: randInt(0, 3, rng) * 50,
      sim: true,
      device: 'Simulated',
      createdAt: now - randInt(18, 40, rng) * DAY,
      lastActive: now - randInt(1, 60, rng) * HOUR,
      consent: name === 'Lova'
        ? { required: true, status: 'pending', parentEmail: 'lova.parent@example.com', requestedAt: now - 5 * HOUR }
        : { required: consentNeeded, status: consentNeeded ? 'approved' : 'not_required', approvedAt: consentNeeded ? now - 20 * DAY : null },
    });
  });

  const sims = state.users.filter((u) => u.name !== 'Lova');
  const byId = Object.fromEntries(state.missions.map((m) => [m.id, m]));
  const rewardById = Object.fromEntries(state.rewards.map((r) => [r.id, r]));
  const userById = Object.fromEntries(state.users.map((u) => [u.id, u]));
  const done = new Set();
  const events = [];

  const completable = state.missions.filter((m) => !m.team);
  // Three weeks of completions, busier on weekdays and recent days.
  for (let d = 20; d >= 0; d--) {
    const dayStart = startOfDay(now - d * DAY);
    const dow = new Date(dayStart).getDay();
    let n = randInt(5, 11, rng) + (dow > 0 && dow < 6 ? 3 : 0) + (d < 7 ? 3 : 0);
    if (d === 0) n = Math.max(2, Math.round(n * Math.min(1, (now - dayStart) / (14 * HOUR))));
    for (let k = 0; k < n; k++) {
      const at = dayStart + 8 * HOUR + Math.floor(rng() * 13 * HOUR);
      if (at > now - 10 * MIN) continue;
      const candidates = completable.filter((m) => m.createdAt < at && m.endsAt > at - DAY);
      if (!candidates.length) continue;
      const m = pick(candidates, rng);
      const u = pick(sims, rng);
      const key = u.id + '|' + m.id;
      if (done.has(key)) continue;
      done.add(key);
      const part = {
        id: uid('p', rng), userId: u.id, missionId: m.id, status: 'completed',
        acceptedAt: at - randInt(30, 600, rng) * MIN, completedAt: at, updatedAt: at, xp: m.xp, attempts: 1,
      };
      if (m.verify === 'quiz') { part.total = m.quiz.questions.length; part.score = Math.max(m.quiz.pass, part.total - randInt(0, 1, rng)); }
      if (m.verify === 'steps') part.steps = m.steps.target + randInt(50, 2400, rng);
      if (m.verify === 'photo') { part.photo = SIM_PHOTOS[m.id === 'm-gym' ? 'gym' : m.id === 'm-cleanup' ? 'litter' : 'review']; part.submittedAt = at - 3 * HOUR; part.reviewedAt = at; }
      u.xp += m.xp;
      u.lastActive = Math.max(u.lastActive, at);
      const r = m.rewardId && rewardById[m.rewardId];
      if (r && (r.stock == null || r.stock > 0) && rng() < 0.85) {
        if (r.stock != null) r.stock -= 1;
        const v = { id: uid('v', rng), code: voucherCode(rng), userId: u.id, rewardId: r.id, missionId: m.id, issuedAt: at, redeemedAt: null, status: 'active' };
        if (at < now - 20 * HOUR && rng() < 0.6) {
          v.redeemedAt = Math.min(now - 5 * MIN, at + randInt(2, 60, rng) * HOUR);
          v.status = 'redeemed';
          events.push({ kind: 'redeem', at: v.redeemedAt, userId: u.id, rewardId: r.id });
        }
        state.vouchers.push(v);
        part.voucherId = v.id;
      }
      state.parts.push(part);
      events.push({ kind: 'complete', at, userId: u.id, missionId: m.id, xp: m.xp });
      if (rng() < 0.5) events.push({ kind: 'join', at: part.acceptedAt, userId: u.id, missionId: m.id });
    }
  }

  // Team quest: most students have contributed steps, ~62% of the goal.
  const team = byId['m-team'];
  let teamTotal = 0;
  sims.slice(0, 19).forEach((u, i) => {
    const steps = randInt(9000, 34000, rng);
    teamTotal += steps;
    const at = now - randInt(1, 140, rng) * HOUR;
    state.parts.push({ id: uid('p', rng), userId: u.id, missionId: team.id, status: 'active', acceptedAt: at - 2 * DAY, updatedAt: at, steps, attempts: 0 });
    if (i % 3 === 0) events.push({ kind: 'team', at, userId: u.id, missionId: team.id, steps });
  });
  team.team.base = Math.max(0, Math.round(team.team.goal * 0.62) - teamTotal);

  // A few active (in progress) missions and three photos waiting for approval.
  const pending = [
    [['u-noah', 'u-hugo', 'u-liam', 'u-omar'], 'm-gym', 'gym', 'Coach Sam stamped it after the session!', 95],
    [['u-sara', 'u-elsa', 'u-freja', 'u-ali'], 'm-cleanup', 'litter', 'Filled a whole bag at Lake Park', 40],
    [['u-ebba', 'u-nora', 'u-alice', 'u-linnea'], 'm-review', 'review', 'Review of the book I read for English', 14],
  ];
  for (const [candidates, missionId, photo, note, minsAgo] of pending) {
    const at = now - minsAgo * MIN;
    const userId = candidates.find((id) => !done.has(id + '|' + missionId));
    if (!userId) continue;
    done.add(userId + '|' + missionId);
    state.parts.push({ id: uid('p', rng), userId, missionId, status: 'pending', acceptedAt: at - 2 * HOUR, submittedAt: at, updatedAt: at, photo: SIM_PHOTOS[photo], note, attempts: 1 });
    events.push({ kind: 'submit', at, userId, missionId });
  }
  for (let i = 0; i < 9; i++) {
    const u = pick(sims, rng);
    const m = pick(state.missions.filter((x) => x.status === 'live' && !x.team), rng);
    if (done.has(u.id + '|' + m.id) || state.parts.some((p) => p.userId === u.id && p.missionId === m.id)) continue;
    const at = now - randInt(20, 1800, rng) * MIN;
    state.parts.push({ id: uid('p', rng), userId: u.id, missionId: m.id, status: 'active', acceptedAt: at, updatedAt: at, steps: m.verify === 'steps' ? randInt(500, 4000, rng) : 0, attempts: 0 });
    events.push({ kind: 'join', at, userId: u.id, missionId: m.id });
  }

  // Mission announcements.
  for (const m of state.missions) if (m.createdAt > now - 21 * DAY) events.push({ kind: 'publish', at: m.createdAt, missionId: m.id, hostId: m.hostId });
  events.push({ kind: 'signup', at: now - 5 * HOUR, userId: 'u-lova' });

  events.sort((a, b) => b.at - a.at);
  state.feed = events.slice(0, 160).map((e) => ({ id: uid('f', rng), ...e }));
  return state;
}

export function voucherCode(rng = Math.random) {
  return 'SQ-' + makeCode(4, rng) + '-' + makeCode(4, rng);
}
