// ErfZero preload: exposes a small, typed bridge to the renderer (window.erf).
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('erf', {
  isDesktop: true,
  openProject: () => ipcRenderer.invoke('project:open'),
  saveProject: (path, content) => ipcRenderer.invoke('project:save', path, content),
  saveProjectAs: (content, defaultName) => ipcRenderer.invoke('project:saveAs', content, defaultName),
  exportFile: (opts) => ipcRenderer.invoke('file:export', opts),
  exportPdf: (opts) => ipcRenderer.invoke('pdf:export', opts),
  recentList: () => ipcRenderer.invoke('recent:list'),
  recentOpen: (path) => ipcRenderer.invoke('recent:open', path),
  storeGet: (key) => ipcRenderer.invoke('store:get', key),
  storeSet: (key, value) => ipcRenderer.invoke('store:set', key, value),
  autosaveWrite: (content) => ipcRenderer.invoke('autosave:write', content),
  autosaveRead: () => ipcRenderer.invoke('autosave:read'),
  autosaveClear: () => ipcRenderer.invoke('autosave:clear'),
  fetchEcbRates: () => ipcRenderer.invoke('rates:ecb'),
  appInfo: () => ipcRenderer.invoke('app:info'),
  appMetrics: () => ipcRenderer.invoke('app:metrics'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  setTitle: (title) => ipcRenderer.invoke('window:setTitle', title),
  setDirty: (dirty) => ipcRenderer.invoke('window:setDirty', dirty),
  closeNow: () => ipcRenderer.invoke('window:closeNow'),
  onMenu: (cb) => {
    const listener = (_e, command) => cb(command);
    ipcRenderer.on('menu', listener);
    return () => ipcRenderer.removeListener('menu', listener);
  },
  onOpenFile: (cb) => {
    const listener = (_e, file) => cb(file);
    ipcRenderer.on('open-file', listener);
    return () => ipcRenderer.removeListener('open-file', listener);
  },
});
