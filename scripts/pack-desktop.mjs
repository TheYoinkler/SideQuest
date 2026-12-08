// Packages the hub + admin console as a Windows desktop app ("SideQuest Hub.exe") with Electron.
// Run `npm run build` first. Output: release/SideQuest-Hub-win-x64.zip
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ELECTRON = process.env.ELECTRON_VERSION || '45.6.1';
const NAME = 'SideQuest Hub';

// 1. Stage the app folder: Electron main + preload, the bundled hub server and the built web apps.
const stage = fs.mkdtempSync('/tmp/sq-desktop-stage-');
const app = path.join(stage, 'app');
fs.mkdirSync(path.join(app, 'hub'), { recursive: true });
for (const f of ['main.cjs', 'preload.cjs']) fs.copyFileSync(path.join(root, 'desktop', f), path.join(app, f));
fs.cpSync(path.join(root, 'desktop/assets'), path.join(app, 'assets'), { recursive: true });
fs.copyFileSync(path.join(root, 'dist/hub/server.cjs'), path.join(app, 'hub/server.cjs'));
fs.cpSync(path.join(root, 'dist/web'), path.join(app, 'web'), { recursive: true });
fs.copyFileSync(path.join(root, 'desktop/package.json'), path.join(app, 'package.json'));

// 2. Package for Windows x64.
const out = path.join(stage, 'out');
const [dir] = await packager({
  dir: app,
  out,
  name: NAME,
  executableName: NAME,
  platform: 'win32',
  arch: 'x64',
  electronVersion: ELECTRON,
  appVersion: '1.0.0',
  buildVersion: '1.0.0',
  appCopyright: 'SideQuest prototype',
  icon: path.join(root, 'desktop/assets/icon.ico'),
  win32metadata: { CompanyName: 'SideQuest', ProductName: NAME, FileDescription: NAME, InternalName: NAME },
  asar: false,
  prune: false,
  overwrite: true,
  quiet: true,
});
console.log('packaged', dir);

// Keep only the English and Swedish UI locales (Electron falls back to en-US); saves ~45 MB.
const locales = path.join(dir, 'locales');
for (const f of fs.readdirSync(locales)) if (!['en-US.pak', 'sv.pak'].includes(f)) fs.rmSync(path.join(locales, f));
fs.writeFileSync(
  path.join(dir, 'README.txt'),
  [
    'SideQuest Hub',
    '=============',
    '',
    'Double-click "SideQuest Hub.exe" to start the hub and open the admin console.',
    '',
    '- Windows may say "Windows protected your PC" because this prototype is not code-signed:',
    '  click "More info" and then "Run anyway".',
    '- When Windows Firewall asks, allow SideQuest Hub on Private networks so phones can connect.',
    '- Phones on the same Wi-Fi join via "Connect a phone" in the console (QR code), or at',
    '  http://<this computer\'s IP>:5050/app/ in a phone browser.',
    '- Data is kept in %APPDATA%\\SideQuest Hub\\hub-data (File > Open data folder).',
    '- Settings > Reset demo data restores the example town, students and missions.',
    '',
  ].join('\r\n'),
);

// 3. Zip it.
const release = path.join(root, 'release');
fs.mkdirSync(release, { recursive: true });
const zipPath = path.join(release, 'SideQuest-Hub-win-x64.zip');
fs.rmSync(zipPath, { force: true });
execFileSync('zip', ['-qr9', zipPath, path.basename(dir)], { cwd: out });
console.log('wrote', path.relative(root, zipPath), (fs.statSync(zipPath).size / 1e6).toFixed(1) + ' MB');
