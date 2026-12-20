"use strict";

const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  const handler = (_event, payload) => {
    try { callback(payload); } catch (_) {}
  };
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld("alya", {
  start: () => ipcRenderer.invoke("alya:start"),
  stop: () => ipcRenderer.invoke("alya:stop"),
  repair: () => ipcRenderer.invoke("alya:repair"),
  skip: () => ipcRenderer.invoke("alya:skip"),
  pause: () => ipcRenderer.invoke("alya:pause"),
  resume: () => ipcRenderer.invoke("alya:resume"),
  diagnose: () => ipcRenderer.invoke("alya:diagnose"),
  openData: () => ipcRenderer.invoke("app:openData"),
  copyText: (text) => ipcRenderer.invoke("app:copy", text),
  openExternal: (url) => ipcRenderer.invoke("app:open", url),
  getVersion: () => ipcRenderer.invoke("app:version"),
  getDonateAddress: () => ipcRenderer.invoke("app:donateAddress"),
  minimize: () => ipcRenderer.invoke("win:minimize"),
  close: () => ipcRenderer.invoke("win:close"),
  onLog: (cb) => subscribe("alya:log", cb),
  onSay: (cb) => subscribe("alya:say", cb),
  onEvent: (cb) => subscribe("alya:event", cb),
  onProgress: (cb) => subscribe("alya:progress", cb),
  onTally: (cb) => subscribe("alya:tally", cb),
  onOrbs: (cb) => subscribe("alya:orbs", cb),
  onQuests: (cb) => subscribe("alya:quests", cb),
  onPhase: (cb) => subscribe("alya:phase", cb),
  onDone: (cb) => subscribe("alya:done", cb),
  onRunning: (cb) => subscribe("alya:running", cb)
});