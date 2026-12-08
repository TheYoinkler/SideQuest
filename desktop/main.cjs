// SideQuest Hub for Windows: starts the hub server inside the app and shows the admin console in a window.
// Phones on the same Wi-Fi connect to this computer at http://<this computer's IP>:5050.
const { app, BrowserWindow, Menu, dialog, ipcMain, session, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const ICON = path.join(__dirname, 'assets', 'icon.png');
const PRELOAD = path.join(__dirname, 'preload.cjs');

let hub = null;
let mainWin = null;
let wallWin = null;
const phoneWins = new Set();

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWin) {
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.focus();
    }
  });
  app.whenReady().then(boot);
}

function base() {
  return `http://localhost:${hub.port}`;
}

async function boot() {
  app.setAppUserModelId('com.sidequest.hub');
  const dataDir = path.join(app.getPath('userData'), 'hub-data');
  fs.mkdirSync(dataDir, { recursive: true });

  // The admin console may use the webcam to scan voucher QR codes, and shows desktop notifications.
  const allowed = new Set(['media', 'notifications', 'fullscreen', 'clipboard-sanitized-write']);
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => callback(allowed.has(permission)));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => allowed.has(permission));

  try {
    const { startHub } = require('./hub/server.cjs');
    hub = await startHub({
      port: 5050,
      dataDir,
      webDir: path.join(__dirname, 'web'),
      log: (...args) => console.log('[hub]', ...args),
    });
  } catch (err) {
    dialog.showErrorBox('SideQuest Hub could not start', String((err && err.message) || err));
    app.quit();
    return;
  }

  ipcMain.handle('sq:open-data', () => shell.openPath(dataDir));
  ipcMain.handle('sq:open-wall', () => openWall());
  ipcMain.handle('sq:open-phone', () => openPhone());
  ipcMain.handle('sq:info', () => ({ port: hub.port, lanUrl: hub.lanUrl, dataDir, version: app.getVersion() }));
  ipcMain.on('sq:close-window', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.close();
  });

  buildMenu(dataDir);
  createMain();
}

function guardNavigation(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(base() + '/app')) {
      openPhone(url);
    } else if (/^https?:/.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(base())) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });
}

function createMain() {
  mainWin = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    title: 'SideQuest Hub',
    icon: ICON,
    backgroundColor: '#0D0E17',
    autoHideMenuBar: true,
    webPreferences: { preload: PRELOAD, contextIsolation: true, sandbox: false },
  });
  guardNavigation(mainWin);
  mainWin.once('ready-to-show', () => {
    mainWin.maximize();
    mainWin.show();
  });
  mainWin.on('closed', () => {
    mainWin = null;
    app.quit();
  });
  mainWin.loadURL(base() + '/admin/');
}

/** The Live Wall in its own window, so it can be dragged to a projector or second screen. */
function openWall() {
  if (wallWin) {
    wallWin.focus();
    return;
  }
  wallWin = new BrowserWindow({
    width: 1280,
    height: 760,
    title: 'SideQuest Live Wall',
    icon: ICON,
    backgroundColor: '#0D0E17',
    autoHideMenuBar: true,
    webPreferences: { preload: PRELOAD, contextIsolation: true, sandbox: false },
  });
  guardNavigation(wallWin);
  wallWin.on('closed', () => {
    wallWin = null;
  });
  wallWin.loadURL(base() + '/admin/?wall=1#/wall');
}

/** A phone-sized window running the student app against this hub (handy for demos without a phone). */
function openPhone(url) {
  const win = new BrowserWindow({
    width: 412,
    height: 860,
    resizable: true,
    title: 'SideQuest (phone preview)',
    icon: ICON,
    backgroundColor: '#0D0E17',
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, partition: 'phone-' + Date.now() },
  });
  phoneWins.add(win);
  win.on('closed', () => phoneWins.delete(win));
  guardNavigation(win);
  win.loadURL(url || base() + '/app/');
}

function buildMenu(dataDir) {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Open Live Wall window', accelerator: 'CmdOrCtrl+L', click: () => openWall() },
        { label: 'Open phone preview window', accelerator: 'CmdOrCtrl+P', click: () => openPhone() },
        { type: 'separator' },
        { label: 'Open data folder', click: () => shell.openPath(dataDir) },
        {
          label: 'Show phone address',
          click: () =>
            dialog.showMessageBox(mainWin, {
              type: 'info',
              title: 'Connect a phone',
              message: hub.lanUrl ? `Phones on the same Wi-Fi can join at\n${hub.lanUrl}` : 'No Wi-Fi network found on this computer.',
              detail: 'In the SideQuest app choose "Join a hub" and scan the QR code shown under "Connect a phone", or type this address.',
            }),
        },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => {
  if (hub) {
    const h = hub;
    hub = null;
    h.close().catch(() => {});
  }
});
