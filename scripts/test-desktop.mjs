// Smoke test for desktop/main.cjs without Electron: a stand-in `electron` module records what the
// main process does, while the real hub server starts. Then Chrome checks the desktop-only admin features.
// Usage: node scripts/test-desktop.mjs <path to packaged resources/app>
import Module from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const appDir = path.resolve(process.argv[2] || 'desktop');
const require = Module.createRequire(import.meta.url);
const log = [];
const handlers = {};
const wins = [];

class BrowserWindow {
  constructor(o) {
    this.o = o;
    this.webContents = { setWindowOpenHandler: (f) => (this.openHandler = f), on: () => {} };
    wins.push(this);
  }
  once(ev, f) { if (ev === 'ready-to-show') setTimeout(f, 5); }
  on() {}
  maximize() {}
  show() { log.push(['show', this.o.title]); }
  focus() {}
  loadURL(u) { log.push(['load', this.o.title, u]); }
  static fromWebContents() { return null; }
}
const userData = fs.mkdtempSync('/tmp/sq-electron-test-');
const electron = {
  app: {
    requestSingleInstanceLock: () => true,
    on: () => {},
    whenReady: () => Promise.resolve(),
    setAppUserModelId: () => {},
    getPath: () => userData,
    getVersion: () => '1.0.0',
    quit: () => log.push(['quit']),
  },
  BrowserWindow,
  Menu: { buildFromTemplate: (t) => t, setApplicationMenu: (m) => log.push(['menu', m.map((x) => x.label).join('/')]) },
  dialog: { showErrorBox: (a, b) => log.push(['ERROR', a, b]), showMessageBox: () => {} },
  ipcMain: { handle: (n, f) => (handlers[n] = f), on: (n, f) => (handlers[n] = f) },
  session: { defaultSession: { setPermissionRequestHandler: () => {}, setPermissionCheckHandler: () => {} } },
  shell: { openPath: (p) => log.push(['openPath', p]), openExternal: (u) => log.push(['openExternal', u]) },
};
const origLoad = Module._load;
Module._load = function (request, ...rest) {
  return request === 'electron' ? electron : origLoad.call(this, request, ...rest);
};

require(path.join(appDir, 'main.cjs'));
await new Promise((r) => setTimeout(r, 1500));

const fail = (m) => { console.error('FAIL:', m); console.error(log); process.exit(1); };
if (log.some((l) => l[0] === 'ERROR')) fail('hub did not start');
const main = log.find((l) => l[0] === 'load' && l[1] === 'SideQuest Hub');
if (!main) fail('main window not loaded');
const adminUrl = main[2];
const base = new URL(adminUrl).origin;
const res = await fetch(adminUrl);
if (res.status !== 200) fail('admin page status ' + res.status);
const info = await (await fetch(base + '/api/info')).json();
for (const h of ['sq:open-data', 'sq:open-wall', 'sq:open-phone', 'sq:info', 'sq:close-window']) if (!handlers[h]) fail('missing IPC ' + h);
handlers['sq:open-wall']();
handlers['sq:open-phone']();
handlers['sq:open-data']();
wins[0].openHandler({ url: 'https://example.org/' });
wins[0].openHandler({ url: base + '/app/' });
const loads = log.filter((l) => l[0] === 'load').map((l) => l[1] + ' -> ' + l[2]);
console.log('menu:', log.find((l) => l[0] === 'menu')[1]);
console.log('hub info:', JSON.stringify(info).slice(0, 120));
console.log('windows loaded:\n  ' + loads.join('\n  '));
console.log('external:', log.filter((l) => l[0] === 'openExternal').map((l) => l[1]).join(', '));
console.log('data folder:', log.find((l) => l[0] === 'openPath')[1]);
if (!loads.some((l) => l.includes('/admin/?wall=1#/wall'))) fail('wall window');
if (loads.filter((l) => l.includes('/app/')).length !== 2) fail('phone windows');

// Desktop-only UI in the admin console, with window.sqDesktop provided as the preload would.
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  window.__desk = [];
  window.sqDesktop = {
    platform: 'win32',
    openDataFolder: () => window.__desk.push('data'),
    openWall: () => window.__desk.push('wall'),
    openPhone: () => window.__desk.push('phone'),
    info: async () => ({}),
    closeWindow: () => window.__desk.push('close'),
  };
});
await page.goto(adminUrl);
await page.getByRole('button', { name: 'Live Wall', exact: true }).click();
await page.getByRole('button', { name: 'Connect a phone', exact: true }).click();
await page.getByRole('button', { name: 'Preview the phone app on this computer' }).click();
await page.screenshot({ path: '/tmp/e2e/30-desktop-pair.png' });
const before = await page.evaluate(() => window.__desk);
await page.goto(base + '/admin/?wall=1#/wall');
await page.waitForTimeout(800);
await page.screenshot({ path: '/tmp/e2e/31-wall-window.png' });
await page.keyboard.press('Escape');
const desk = before.concat(await page.evaluate(() => window.__desk));
console.log('desktop calls from UI:', desk.join(', '));
if (desk.join(',') !== 'wall,phone,close') fail('desktop UI calls: ' + desk.join(','));
if (errors.length) fail('page errors: ' + errors.join(' | '));
await browser.close();
console.log('desktop smoke test passed');
process.exit(0);
