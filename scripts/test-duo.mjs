// End-to-end check of the web demo (dist/duo): the phone joins the in-page hub, plays a quest,
// the hub publishes a mission that pops up on the phone, and the console approves a proof.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'dist/duo');
const OUT = '/tmp/duo';
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const SANDBOX = !!process.env.SANDBOX; // also check inside a sandboxed frame without allow-same-origin
const WRAP = '<!DOCTYPE html><html><body style="margin:0"><iframe id="wrap" sandbox="allow-scripts allow-forms allow-popups" src="index.html" style="width:100vw;height:100vh;border:0"></iframe></body></html>';
const server = http.createServer((req, res) => {
  if (req.url === '/wrap.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(WRAP); return; }
  const p = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(5090, r));

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => { await wait(400); await page.screenshot({ path: `${OUT}/${SANDBOX ? 'sb-' : ''}${name}.png` }); };

await page.goto(SANDBOX ? 'http://localhost:5090/wrap.html' : 'http://localhost:5090/index.html');
await wait(1800);
const top = SANDBOX ? page.frameLocator('#wrap') : page;
const phone = top.frameLocator('iframe[title="SideQuest phone app"]');
const hub = top.frameLocator('iframe[title="SideQuest Hub console"]');
const tap = (f, text) => f.getByText(text, { exact: false }).first().click();
await shot('01-start');

// Phone joins the hub
await tap(phone, 'Next'); await wait(250);
await tap(phone, 'Next'); await wait(250);
await tap(phone, "Let's go"); await wait(800);
await shot('02-join');
await tap(phone, 'Join Northvale'); await wait(500);
await phone.locator('#p-name').fill('Kim');
await phone.locator('#p-class').fill('8b');
await phone.locator('button[role=checkbox]').click();
await tap(phone, 'Start my first quest');
await wait(2000);
const chip = await top.locator('#phonechip').innerText();
console.log('chip:', chip);
if (!/Kim/.test(chip)) errors.push('presence chip did not show the phone');
await shot('03-joined');

// Quiz on the phone
await tap(phone, 'Down the Rabbit Hole'); await wait(500);
await tap(phone, 'Accept mission'); await wait(700);
await tap(phone, 'Start the quiz'); await wait(400);
for (const a of ['A white rabbit', 'DRINK ME', 'She shrinks', 'A pool of her own tears']) { await tap(phone, a); await wait(450); }
await tap(phone, 'Check my answers');
await wait(2200);
await shot('04-quiz-reveal');
await phone.getByRole('button', { name: 'Later', exact: true }).last().click();
await wait(400);
await phone.locator('button[aria-label=Back]').first().click().catch(() => {});

// The hub console sees Kim's completion; it publishes a mission (through the console's own API path)
const created = await page.frames().find((f) => /admin\/duo\.html/.test(f.url())).evaluate(async () => {
  const res = await fetch('/api/admin/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method: 'createMission', args: [{ title: 'Swim Week: 3 Visits', hostId: 'h-muni', category: 'body', verify: 'checkin', xp: 180, rewardId: 'r-cinema', icon: 'person-swimming', summary: 'Visit Northvale Baths three times this week.', checkin: { place: 'Northvale Baths reception', when: 'Mon–Sun 07:00–21:00' } }] }) });
  return res.status;
});
console.log('createMission status:', created);
await wait(1200);
await shot('05-mission-toast');
const toastSeen = await phone.getByText('Swim Week').first().isVisible().catch(() => false);
if (!toastSeen) errors.push('new mission did not reach the phone');

// Console: approve one of the pending photo proofs from the UI
await tap(hub, 'Approvals'); await wait(800);
await shot('06-approvals');
await hub.getByRole('button', { name: /^Approve/ }).first().click();
await wait(1000);
await shot('07-approved');

// Small screen: one device at a time
await page.setViewportSize({ width: 720, height: 1000 });
await wait(800);
await shot('08-narrow-phone');
await top.getByRole('tab', { name: 'Hub console' }).click();
await wait(800);
await shot('09-narrow-hub');

console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'duo test passed, no page errors');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
