// End-to-end walkthrough: a phone joins the hub, plays every mission type, the host approves
// and redeems from the admin side, and every step is screenshotted.
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:5080';
const OUT = process.argv[3] || '/tmp/e2e';
fs.mkdirSync(OUT, { recursive: true });
const admin = async (method, ...args) => {
  const r = await fetch(BASE + '/api/admin/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method, args }) });
  const j = await r.json();
  if (j.error) throw new Error(method + ': ' + j.error.message);
  return j.result;
};

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.grantPermissions(['camera'], { origin: BASE });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
let n = 0;
const shot = async (name, wait = 500) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const tap = async (text, opts = {}) => { await page.getByText(text, { exact: false, ...opts }).first().click(); };
const btn = async (name) => { await page.getByRole('button', { name, exact: true }).last().click(); };

await page.goto(BASE + '/app/', { waitUntil: 'networkidle' });
await shot('splash', 200);
await page.waitForTimeout(1300);
await shot('intro-1');
await tap('Next'); await page.waitForTimeout(250);
await tap('Next'); await page.waitForTimeout(250);
await shot('intro-3');
await tap("Let's go");
await shot('connect', 800);
await tap('Join Northvale');
await page.waitForTimeout(400);
await page.fill('#p-name', 'Kim');
await page.fill('#p-class', '8b');
await page.click('button[role=checkbox]');
await shot('profile');
await tap('Start my first quest');
await page.waitForTimeout(1500);
await shot('home', 300);
await page.mouse.wheel(0, 700);
await shot('home-scrolled', 400);
await page.mouse.wheel(0, -2000);

// Quiz
await tap('Down the Rabbit Hole');
await shot('mission-quiz');
await tap('Accept mission');
await page.waitForTimeout(700);
await tap('Start the quiz');
await page.waitForTimeout(400);
await shot('quiz-q1');
for (const label of ['A white rabbit', 'DRINK ME', 'She shrinks', 'A pool of her own tears']) {
  await tap(label);
  await page.waitForTimeout(450);
}
await shot('quiz-done');
await tap('Check my answers');
await page.waitForTimeout(1600);
await shot('reveal-quiz', 600);
await btn('Later');
await page.waitForTimeout(400);
await page.locator('button[aria-label=Back]').first().click().catch(() => {});

// Steps
await page.waitForTimeout(400);
await tap('Walk-to-School Week');
await tap('Accept mission');
await page.waitForTimeout(900);
await shot('steps-start');
for (let i = 0; i < 6; i++) { await tap('Add 500 demo steps'); await page.waitForTimeout(350); }
await shot('steps-half', 900);
for (let i = 0; i < 6; i++) { await tap('Add 500 demo steps'); await page.waitForTimeout(350); }
await page.waitForTimeout(2200);
await shot('reveal-steps', 400);
await btn('Continue').catch((e) => console.log('no continue', e.message.slice(0, 80)));
await page.waitForTimeout(400);

// QR check-in (typed code; the fake camera has no QR in view)
const view = await admin('adminView');
const falcons = view.missions.find((m) => m.id === 'm-falcons');
await page.locator('button[aria-label=Back]').first().click().catch(() => {});
await page.waitForTimeout(300);
await tap('Try a Falcons Open Training');
await tap('Accept mission');
await page.waitForTimeout(800);
await tap('Scan check-in code');
await shot('scanner', 1500);
console.log('scanner state', JSON.stringify(await page.evaluate(() => {
  const btns = [...document.querySelectorAll('button')].filter(b => b.textContent.includes('Type the code instead'));
  return { screens: [...document.querySelectorAll('.screen')].map(x => x.className), btns: btns.map((btn) => { const r = btn.getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); return { r: [r.x, r.y, r.width, r.height], hit: el && (el.className || el.tagName) }; }) };
})));
try { await page.getByText('Type the code instead').first().click({ timeout: 5000 }); } catch (e) { console.log('TAP FAIL', e.message.split('\n').filter(l => /locator|resolved|intercept|waiting for/.test(l)).slice(0, 8).join(' || ')); await page.screenshot({ path: OUT + '/fail.png' }); }
await page.fill('input[aria-label=Code]', falcons.checkin.code);
await btn('Continue');
await page.waitForTimeout(1600);
await shot('reveal-checkin', 500);
await btn('Later');
await page.waitForTimeout(300);
await page.locator('button[aria-label=Back]').first().click().catch(() => {});

// Photo proof
await page.waitForTimeout(400);
await tap('Park Clean-up Hero');
await tap('Accept mission');
await page.waitForTimeout(800);
await tap('Add photo proof');
await page.waitForTimeout(1600);
await shot('camera');
await page.locator('button[aria-label="Take photo"]').click();
await page.waitForTimeout(500);
await page.fill('#note', 'Filled a whole bag by the lake!');
await shot('photo-review');
await tap('Send to');
await page.waitForTimeout(1200);
await shot('photo-sent');
await tap('Back to the mission');
await page.waitForTimeout(500);
await shot('mission-pending');

// Host approves on the hub -> the phone celebrates live
const pend = (await admin('adminView')).approvals.find((a) => a.user && a.user.name === 'Kim');
await admin('review', pend.id, true, 'Great job!');
await page.waitForTimeout(1500);
await shot('reveal-approved-live', 600);
await tap('Open my reward');
await page.waitForTimeout(700);
await shot('voucher');
const me = (await admin('adminView')).vouchers.find((v) => v.user && v.user.name === 'Kim' && v.status === 'active');
await admin('redeemVoucher', me.code);
await page.waitForTimeout(1500);
await shot('voucher-redeemed-live', 500);
await page.locator('button[aria-label=Back]').first().click();
await page.waitForTimeout(400);

// Host posts a new mission -> notification on the phone
await page.locator('button[aria-label=Back]').first().click().catch(() => {});
await page.waitForTimeout(400);
await admin('createMission', { title: 'Swim Week: 3 Visits', hostId: 'h-muni', category: 'body', verify: 'checkin', xp: 180, rewardId: 'r-cinema', icon: 'person-swimming', summary: 'Visit Northvale Baths three times this week.', checkin: { place: 'Northvale Baths reception', when: 'Mon–Sun 07:00–21:00' } });
await page.waitForTimeout(1400);
await shot('new-mission-toast', 200);

// Tabs
await page.getByRole('button', { name: 'Wallet' }).click();
await shot('wallet', 600);
await page.getByRole('button', { name: 'Team' }).click();
await shot('team', 600);
await page.getByRole('button', { name: 'Me' }).click();
await shot('me', 600);
await page.mouse.wheel(0, 900);
await shot('me-scrolled', 500);

console.log(errors.length ? 'PAGE ERRORS:\n' + errors.join('\n') : 'no page errors');
await browser.close();
