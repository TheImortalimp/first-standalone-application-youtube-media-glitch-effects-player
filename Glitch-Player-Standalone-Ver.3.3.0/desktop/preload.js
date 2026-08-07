const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('glitchDesktop', {
  pickLocalMedia: () => ipcRenderer.invoke('pick-local-media'),
  resolveLocalArtwork: (audioPath) => ipcRenderer.invoke('resolve-local-artwork', audioPath)
});
