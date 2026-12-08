// Exposes a few desktop-only actions to the admin console as window.sqDesktop.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sqDesktop', {
  platform: process.platform,
  openDataFolder: () => ipcRenderer.invoke('sq:open-data'),
  openWall: () => ipcRenderer.invoke('sq:open-wall'),
  openPhone: () => ipcRenderer.invoke('sq:open-phone'),
  info: () => ipcRenderer.invoke('sq:info'),
  closeWindow: () => ipcRenderer.send('sq:close-window'),
});
