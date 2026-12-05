import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("attendance", {
  getState: () => ipcRenderer.invoke("getState"),
  onState: (cb) => {
    ipcRenderer.on("state", (_event, state) => cb(state));
  },
  filter: (query) => ipcRenderer.invoke("filter", query),
  studentRoster: (input) => ipcRenderer.invoke("studentRoster", input),
  enrollNewStudent: (input) => ipcRenderer.invoke("enrollNewStudent", input),
  cancelStudentCreation: () => ipcRenderer.invoke("cancelStudentCreation"),
  assign: (key) => ipcRenderer.invoke("assign", key),
  addMoreScans: () => ipcRenderer.invoke("addMoreScans"),
  rescan: () => ipcRenderer.invoke("rescan"),
  discardScans: () => ipcRenderer.invoke("discardScans"),
  finishEnroll: () => ipcRenderer.invoke("finishEnroll"),
  saveConfig: (config) => ipcRenderer.invoke("saveConfig", config),
  setLocalEnvironment: (environment) => ipcRenderer.invoke("setLocalEnvironment", environment),
  setTestMode: (enabled) => ipcRenderer.invoke("setTestMode", enabled),
  signInAshbal: () => ipcRenderer.invoke("signInAshbal"),
  cancelAshbalSignIn: () => ipcRenderer.invoke("cancelAshbalSignIn"),
  signOutAshbal: () => ipcRenderer.invoke("signOutAshbal"),
  pickFile: (kind) => ipcRenderer.invoke("pickFile", kind),
  openSettings: () => ipcRenderer.invoke("openSettings"),
  openPrints: () => ipcRenderer.invoke("openPrints"),
  closePrints: () => ipcRenderer.invoke("closePrints"),
  listPrints: (query) => ipcRenderer.invoke("listPrints", query),
  deleteStudentPrints: (key) => ipcRenderer.invoke("deleteStudentPrints", key),
  clearFingerprints: () => ipcRenderer.invoke("clearFingerprints"),
  markPresent: (studentId) => ipcRenderer.invoke("markPresent", studentId),
  undoAttendance: (input) => ipcRenderer.invoke("undoAttendance", input),
  closeSettings: () => ipcRenderer.invoke("closeSettings"),
  updateAction: () => ipcRenderer.invoke("updateAction"),
});
