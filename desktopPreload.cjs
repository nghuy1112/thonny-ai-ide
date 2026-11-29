const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("thonnyClipboard", {
  write: code => ipcRenderer.invoke("thonny:copy-code", code),
});
