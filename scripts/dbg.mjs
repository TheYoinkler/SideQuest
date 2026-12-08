import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', e.message));
await page.goto('http://localhost:5080/app/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.getByText("Skip").click();
await page.getByText('Explore the demo town').click();
await page.fill('#p-name', 'Dbg'); await page.click('button[role=checkbox]');
await page.getByText('Start my first quest').click();
await page.waitForTimeout(1200);
await page.getByText('Try a Falcons Open Training').first().click();
await page.getByText('Accept mission').click();
await page.waitForTimeout(800);
await page.getByText('Scan check-in code').click();
await page.waitForTimeout(1500);
const info = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('button')].filter(b => b.textContent.includes('Type the code instead'));
  return btns.map((btn) => { const r = btn.getBoundingClientRect(); const el = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2); return { r: [r.x, r.y, r.width, r.height], hit: el && (el.className || el.tagName), screens: document.querySelectorAll('.screen').length }; });
});
console.log(JSON.stringify(info));
try { await page.getByText('Type the code instead').first().click({ timeout: 4000 }); console.log('click ok'); } catch (e) { console.log('click failed:', e.message.split('\n').slice(-6).join(' | ')); }
await page.screenshot({ path: '/tmp/dbg.png' });
await browser.close();
