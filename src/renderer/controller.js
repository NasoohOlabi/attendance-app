import { askConfirm, closeConfirm } from "./ConfirmationDialog.jsx";
import { setAttendanceState, setLanguage } from "./state.js";
import { applyDom, setFont, setLang, translate } from "./i18n.js";
import { fingerCue, matchTime, screenForPhase } from "./view.js";

const ready = document.querySelector("#ready");
const pending = document.querySelector("#pending");
const config = document.querySelector("#config");
const headline = document.querySelector("#headline");
const place = document.querySelector("#place");
const placeLabel = document.querySelector("#place-label");
const PLACE_LABEL = { now: "Place your finger", hold: "Hold still", wait: "One moment" };
const detail = document.querySelector("#detail");
const fingerReady = document.querySelector("#finger-ready");
const printsReady = document.querySelector("#prints-ready");
const printsPending = document.querySelector("#prints-pending");
const last = document.querySelector("#last");
const lastName = document.querySelector("#last-name");
const lastMeta = document.querySelector("#last-meta");
const pendingDetail = document.querySelector("#pending-detail");
const search = document.querySelector("#search");
const list = document.querySelector("#list");
const empty = document.querySelector("#empty");
const error = document.querySelector("#error");
const settings = document.querySelector("#settings");
const printsPage = document.querySelector("#prints");
const printsNav = document.querySelector("#prints-nav");
const printsSearch = document.querySelector("#prints-search");
const printsList = document.querySelector("#prints-list");
const printsEmpty = document.querySelector("#prints-empty");
const attendance = document.querySelector("#attendance");
const update = document.querySelector("#update");
const updateDialog = document.querySelector("#update-dialog");
const updateDialogDetail = document.querySelector("#update-dialog-detail");
const updateProgress = document.querySelector("#update-progress");
const updateDialogAction = document.querySelector("#update-dialog-action");
const updateDialogClose = document.querySelector("#update-dialog-close");
const cancel = document.querySelector("#cancel");
const testModeSwitch = document.querySelector("#test-mode");
const testModeIndicator = document.querySelector("#test-mode-indicator");
const testModeProgress = document.querySelector("#test-mode-progress");
const persistentSettings = document.querySelector("#persistent-settings");
let switchingTestMode = false;
const markManual = document.querySelector("#mark-manual");
const manualPick = document.querySelector("#manual-pick");
const manualSearch = document.querySelector("#manual-search");
const manualEmpty = document.querySelector("#manual-empty");
const manualList = document.querySelector("#manual-list");
const rosterActions = document.querySelector("#roster-actions");
const rosterPrev = document.querySelector("#roster-prev");
const rosterNext = document.querySelector("#roster-next");
const dashboard = document.querySelector("#dashboard");
const dashboardView = document.querySelector("#dashboard-view");
const dashboardClose = document.querySelector("#dashboard-close");

let picker = false;
let configOpen = false;
let filterGen = 0;
let linking = false;
let listLoading = false;
let lastState = null;
let dashboardOpen = false;
let printsSeen = false;
let printsGen = 0;
let manualGen = 0;
let manualSearchTimer;
let rosterPage = 1;
let deletingPrints = false;

function renderUpdate(updateState) {
  const info = updateState || {};
  update.hidden = !info.enabled;
  if (!info.enabled) return;
  const labels = {
    idle: "Check for updates",
    checking: "Checking for updates…",
    available: "Download update",
    "up-to-date": "Up to date",
    downloaded: "Restart to update",
    error: "Update unavailable",
  };
  const label = info.status === "downloading"
    ? `${translate("Downloading update…")} ${Math.max(0, Number(info.progress) || 0)}%`
    : translate(labels[info.status] || labels.idle);
  update.querySelector("span").textContent = label;
  update.disabled = info.status === "checking" || info.status === "downloading";
  update.title = info.error || "";
  const modal = ["checking", "available", "downloading", "downloaded", "error"].includes(info.status);
  updateDialog.hidden = !modal;
  if (modal) {
    const progress = Math.max(0, Math.min(100, Number(info.progress) || 0));
    updateProgress.value = progress;
    updateProgress.hidden = !["downloading", "downloaded"].includes(info.status);
    updateDialogDetail.textContent = info.status === "downloading"
      ? `${translate("Downloading update…")} ${progress}%${info.error ? ` — ${info.error}` : ""}`
      : info.error || translate(labels[info.status] || labels.idle);
    updateDialogAction.textContent = translate(info.status === "downloaded" ? "Restart to update" : info.status === "available" ? "Download update" : info.status === "error" ? "Try again" : "Check for updates");
    updateDialogAction.hidden = info.status === "checking" || info.status === "downloading";
  }
}

function setFinger(img, url, show) {
  if (!show || !url) {
    img.hidden = true;
    img.removeAttribute("src");
    return;
  }
  if (img.getAttribute("src") !== url) img.src = url;
  img.hidden = false;
}

function paintGallery(gallery, urls) {
  const frames = [...gallery.querySelectorAll("img")];
  const same = frames.length === urls.length && frames.every((img, index) => img.getAttribute("src") === urls[index]);
  if (!same) {
    gallery.replaceChildren();
    for (const url of urls) {
      const img = document.createElement("img");
      img.className = "finger";
      img.alt = translate("Scanned finger");
      img.src = url;
      gallery.appendChild(img);
    }
  }
  gallery.querySelectorAll("img").forEach((img, index, list) => {
    img.classList.toggle("is-new", index === list.length - 1);
    img.alt = translate("Scanned finger");
  });
  gallery.hidden = false;
}

function showFingers(img, gallery, images, singleUrl) {
  const urls = Array.isArray(images) ? images.filter(Boolean) : [];
  if (urls.length > 1) {
    setFinger(img, "", false);
    paintGallery(gallery, urls);
    return;
  }
  gallery.hidden = true;
  gallery.replaceChildren();
  setFinger(img, singleUrl || urls[0] || "", true);
}

function rescanButton() {
  const button = document.createElement("button");
  button.id = "rescan";
  button.className = "print-rescan";
  button.type = "button";
  button.setAttribute("aria-label", translate("Rescan"));
  button.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2-5.1"/><path d="M19.5 4.5V9H15"/></svg>';
  button.addEventListener("click", () => window.attendance.rescan());
  return button;
}

function paintPendingGallery(images, singleUrl, locked) {
  const listed = Array.isArray(images) ? images.filter(Boolean) : [];
  const urls = listed.length ? listed : singleUrl ? [singleUrl] : [];
  const add = document.querySelector("#more-scans");
  if (!urls.length) {
    printsPending.hidden = true;
    printsPending.classList.remove("is-single");
    printsPending.replaceChildren(add);
    return;
  }
  const frames = [...printsPending.querySelectorAll(".print-frame")];
  const same =
    frames.length === urls.length && frames.every((frame, index) => frame.querySelector("img")?.getAttribute("src") === urls[index]);
  if (!same) {
    printsPending.replaceChildren(
      ...urls.map((url, index) => {
        const frame = document.createElement("div");
        frame.className = "print-frame";
        const img = document.createElement("img");
        img.className = "finger";
        if (urls.length > 1 && index === urls.length - 1) img.classList.add("is-new");
        img.alt = translate("Scanned finger");
        img.src = url;
        frame.append(img);
        if (index === urls.length - 1) frame.append(rescanButton());
        return frame;
      }),
      add,
    );
  } else {
    frames.forEach((frame, index) => {
      const img = frame.querySelector("img");
      if (img) {
        img.classList.toggle("is-new", urls.length > 1 && index === urls.length - 1);
        img.alt = translate("Scanned finger");
      }
      const rescan = frame.querySelector(".print-rescan");
      if (rescan) rescan.setAttribute("aria-label", translate("Rescan"));
    });
    if (add.parentElement !== printsPending) printsPending.append(add);
  }
  printsPending.classList.toggle("is-single", urls.length === 1);
  printsPending.hidden = false;
  add.disabled = locked;
  const rescan = printsPending.querySelector("#rescan");
  if (rescan) rescan.disabled = locked;
}

function closeManualPick() {
  clearTimeout(manualSearchTimer);
  manualGen += 1;
  rosterPage = 1;
  manualPick.hidden = true;
  manualSearch.value = "";
  manualList.replaceChildren();
  manualEmpty.hidden = true;
}

function show(name) {
  if (name !== "ready") closeManualPick();
  ready.hidden = dashboardOpen || name !== "ready";
  pending.hidden = name !== "pending";
  config.hidden = name !== "config";
  printsPage.hidden = name !== "prints";
  settings.hidden = linking;
  dashboard.hidden = name !== "ready";
  dashboardView.hidden = !dashboardOpen;
  ready.classList.toggle("ready", name === "ready");
  const current = dashboardOpen ? "dashboard" : name === "config" ? "settings" : name === "prints" ? "prints" : name === "ready" ? "attendance" : "";
  attendance.setAttribute("aria-current", current === "attendance" ? "page" : "false");
  dashboard.setAttribute("aria-current", current === "dashboard" ? "page" : "false");
  settings.setAttribute("aria-current", current === "settings" ? "page" : "false");
  printsNav.setAttribute("aria-current", current === "prints" ? "page" : "false");
}

function renderList(students) {
  list.replaceChildren();
  empty.hidden = students.length !== 0 || listLoading;
  for (const student of students) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.disabled = linking;
    const name = document.createElement("span");
    name.dir = "auto";
    name.textContent = student.studentName || student.studentId || translate("Student");
    const sub = document.createElement("span");
    sub.className = "sub";
    const bits = [];
    if (student.studentId && student.studentId !== student.studentName) bits.push(student.studentId);
    const prints = Number(student.printCount) || 0;
    if (prints > 0) bits.push(translate(prints === 1 ? "1 print" : `${prints} prints`));
    else if (student.hasPrint) bits.push(translate("add"));
    sub.textContent = bits.join(" · ");
    button.append(name, sub);
    button.addEventListener("click", () => choose(student.key));
    item.append(button);
    list.append(item);
  }
}

async function refreshList() {
  const gen = ++filterGen;
  const result = await window.attendance.filter(search.value);
  if (gen !== filterGen) return;
  const students = Array.isArray(result) ? result : result?.students || [];
  empty.textContent = translate(Array.isArray(result) ? "No matching students" : result?.error || "No matching students");
  renderList(students);
}

async function choose(key) {
  if (linking) return;
  linking = true;
  for (const button of list.querySelectorAll("button")) button.disabled = true;
  const result = await window.attendance.assign(key);
  linking = false;
  if (!result?.ok) await refreshList();
}

const newStudentForm = document.querySelector("#new-student-form");
const newStudentDetails = document.querySelector("#new-student");
newStudentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (linking) return;
  const data = new FormData(newStudentForm);
  const button = newStudentForm.querySelector("button");
  button.disabled = true;
  try {
    const result = await window.attendance.enrollNewStudent({
      studentId: data.get("studentId"),
      studentName: data.get("studentName"),
    });
    if (result?.ok) {
      newStudentForm.reset();
      newStudentDetails.open = false;
    }
  } finally {
    button.disabled = false;
  }
});

function fillConfig(state) {
  const cfg = state.config || {};
  document.querySelector("#app-version").textContent = state.appVersion || state.update?.version || "—";
  document.querySelector("#cfg-exe").value = cfg.zk4500Cli || "";
  document.querySelector("#cfg-dir").textContent = state.fingerprintDir || cfg.fingerprintDir || "";
  for (const button of document.querySelectorAll("[data-track]")) button.setAttribute("aria-pressed", String(button.dataset.track === (cfg.updateChannel || "stable")));
  cancel.hidden = !state.canCloseSettings;
}

export async function undoToday(person) {
  if (typeof window.attendance.undoAttendance !== "function") {
    error.hidden = false;
    error.textContent = translate("Close the app and open it again, then undo.");
    return;
  }
  const accepted = await askConfirm({
    title: "Remove from today?",
    name: person.name,
    detail: lastState?.testMode ? "Remove this student from today's test attendance." : "Remove this student from today's attendance.",
    confirmLabel: "Remove",
  });
  if (!accepted) return;
  const result = await window.attendance.undoAttendance({ studentId: person.studentId, rowNumber: person.rowNumber, logRow: person.logRow });
  if (!result?.ok && result?.error) {
    error.hidden = false;
    error.textContent = translate(result.error);
  }
}

function render(state) {
  if (lastState && Boolean(lastState.testMode) !== Boolean(state.testMode)) {
    closeConfirm(false);
    closeManualPick();
    dashboardOpen = false;
    ++printsGen;
    ++filterGen;
    clearTimeout(searchTimer);
    list.replaceChildren();
    printsList.replaceChildren();
    search.value = "";
    printsSearch.value = "";
  }
  lastState = state;
  // Keep the installed build visible even when settings was already open.
  const version = document.querySelector("#app-version");
  if (version) version.textContent = state.appVersion || state.update?.version || "—";
  const testing = Boolean(state.testMode);
  testModeSwitch.checked = testing;
  testModeSwitch.disabled = switchingTestMode || Boolean(state.ashbal?.signingIn);
  testModeIndicator.hidden = !testing;
  persistentSettings.disabled = testing;
  document.querySelector("#save").hidden = testing;
  cancel.textContent = translate(testing ? "Done" : "Cancel");
  renderUpdate(testing ? null : state.update);
  if (testing) updateDialog.hidden = true;
  const account = state.ashbal || {};
  const signedIn = Boolean(account.name);
  document.querySelector("#sign-in-ashbal").hidden = signedIn || account.signingIn;
  document.querySelector("#cancel-ashbal-sign-in").hidden = !account.signingIn;
  document.querySelector("#sign-out-ashbal").hidden = !signedIn;
  document.querySelector("#ashbal-status").textContent = translate(account.message || (
    account.signingIn ? "Complete sign-in in your browser." : signedIn ? "Signed in to Ashbal" : "Signed out of Ashbal"
  ));
  const accountName = document.querySelector("#ashbal-name");
  accountName.textContent = account.name || "";
  accountName.hidden = !signedIn;
  newStudentDetails.hidden = !signedIn;
  const mode = screenForPhase(state.phase);
  const enteredPicker = mode === "pending" && !picker;
  const enteredConfig = mode === "config" && !configOpen;
  picker = mode === "pending";
  configOpen = mode === "config";
  const enteredPrints = mode === "prints" && !printsSeen;
  printsSeen = mode === "prints";
  linking = state.phase === "linking";
  show(mode);
  setAttendanceState(state);
  if (dashboardOpen) return;
  if (mode === "ready") {
    headline.textContent = translate(state.headline || "Place a finger");
    detail.textContent = translate(state.detail || "Listening");
    const cue = fingerCue(state.trace);
    place.dataset.cue = cue;
    placeLabel.textContent = translate(PLACE_LABEL[cue]);
    showFingers(fingerReady, printsReady, state.scanImages, state.scanImage);
    const enrollActions = document.querySelector("#enroll-actions");
    enrollActions.hidden = !state.enroll;
    document.querySelector("#enroll-done").textContent = state.enroll
      ? translate(`Done · ${state.enroll.count} scan${state.enroll.count === 1 ? "" : "s"}`)
      : translate("Done");
    if (state.lastMatch) {
      last.hidden = false;
      lastName.dir = "auto";
      lastName.textContent = state.lastMatch.studentName || state.lastMatch.studentId || translate("Student");
      const when = matchTime(state.lastMatch.at);
      lastMeta.replaceChildren();
      if (state.lastMatch.studentId) {
        const id = document.createElement("span");
        id.dir = "ltr";
        id.textContent = state.lastMatch.studentId;
        lastMeta.append(id);
      }
      if (state.lastMatch.studentId && when) lastMeta.append(document.createTextNode("  ·  "));
      if (when) {
        const time = document.createElement("span");
        time.dir = "ltr";
        time.textContent = when;
        lastMeta.append(time);
      }
    } else {
      last.hidden = true;
    }
  } else {
    showFingers(fingerReady, printsReady, [], "");
  }
  if (mode === "pending") {
    paintPendingGallery(state.scanImages, state.scanImage, linking);
    document.querySelector("#discard-scans").disabled = linking;
    listLoading = String(state.detail || "").startsWith("Loading");
    pendingDetail.textContent = translate(state.detail || "Choose who this print belongs to.");
    if (enteredPicker) {
      search.value = "";
      newStudentForm.reset();
      newStudentDetails.open = false;
      search.focus();
    }
    refreshList();
  } else {
    paintPendingGallery([], "", false);
  }
  if (mode === "config") {
    cancel.hidden = !state.canCloseSettings;
    if (enteredConfig) fillConfig(state);
    document.querySelector("#config-detail").textContent = translate(state.detail || "Ashbal account and scanner.");
  }
  if (mode === "prints") {
    document.querySelector("#prints-detail").textContent = translate(state.detail || "Remove one student's fingerprints from this computer.");
    if (enteredPrints) {
      printsSearch.value = "";
      refreshPrints();
    }
  }
  error.hidden = !state.error;
  error.textContent = translate(state.error || "");
}

dashboard.addEventListener("click", async () => {
  dashboardOpen = true;
  if (!printsPage.hidden) await window.attendance.closePrints();
  show("ready");
});
dashboardClose.addEventListener("click", () => {
  dashboardOpen = false;
  show("ready");
});
attendance.addEventListener("click", () => {
  const settingsOpen = !config.hidden;
  const printsOpen = !printsPage.hidden;
  dashboardOpen = false;
  if (settingsOpen) {
    show("config");
    window.attendance.closeSettings();
    return;
  }
  if (printsOpen) {
    show("prints");
    window.attendance.closePrints();
    return;
  }
  show(screenForPhase(lastState?.phase));
});
printsNav.addEventListener("click", () => {
  if (!printsPage.hidden) return;
  dashboardOpen = false;
  window.attendance.openPrints();
});

let searchTimer;
search.addEventListener("input", () => {
  clearTimeout(searchTimer);
  filterGen += 1;
  list.replaceChildren();
  empty.hidden = false;
  empty.textContent = translate("Searching students…");
  searchTimer = setTimeout(() => refreshList(), 350);
});
search.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  const first = list.querySelector("button");
  if (first && !first.disabled) first.click();
});
async function dropKeptScans() {
  if (typeof window.attendance.discardScans !== "function") {
    error.hidden = false;
    error.textContent = translate("Close the app and open it again, then cancel.");
    return;
  }
  const accepted = await askConfirm({
    title: "Drop these scans?",
    detail: "These scans are dropped. No student is saved.",
    confirmLabel: "Drop scans",
  });
  if (!accepted) return;
  const result = await window.attendance.discardScans();
  if (!result?.ok && result?.error) {
    error.hidden = false;
    error.textContent = translate(result.error);
  }
}

document.querySelector("#discard-scans").addEventListener("click", dropKeptScans);
document.querySelector("#enroll-cancel").addEventListener("click", dropKeptScans);
document.querySelector("#more-scans").addEventListener("click", async () => {
  if (typeof window.attendance.addMoreScans !== "function") {
    error.hidden = false;
    error.textContent = translate("Close the app and open it again, then add more scans.");
    return;
  }
  const button = document.querySelector("#more-scans");
  button.disabled = true;
  try {
    const result = await window.attendance.addMoreScans();
    if (!result?.ok && result?.error) {
      error.hidden = false;
      error.textContent = translate(result.error);
    }
  } finally {
    button.disabled = false;
  }
});
document.querySelector("#enroll-done").addEventListener("click", () => window.attendance.finishEnroll());
settings.addEventListener("click", () => {
  if (!config.hidden) return;
  dashboardOpen = false;
  window.attendance.openSettings();
});

function renderPrints(students) {
  printsList.replaceChildren();
  const query = printsSearch.value.trim();
  printsEmpty.hidden = students.length !== 0;
  printsEmpty.textContent = translate(query ? "No matching students" : "No fingerprints stored");
  for (const student of students) {
    const item = document.createElement("li");
    const person = document.createElement("div");
    person.className = "print-person";
    const name = document.createElement("span");
    name.dir = "auto";
    name.textContent = student.studentName || student.studentId || translate("Student");
    const sub = document.createElement("span");
    sub.className = "sub";
    const bits = [];
    if (student.studentId && student.studentId !== student.studentName) bits.push(student.studentId);
    const count = Number(student.count) || 0;
    if (count > 0) bits.push(translate(count === 1 ? "1 print" : `${count} prints`));
    sub.textContent = bits.join(" · ");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "danger";
    button.disabled = deletingPrints;
    button.textContent = translate("Delete");
    button.addEventListener("click", () => removePrints(student));
    person.append(name, sub, button);
    item.append(person);
    printsList.append(item);
  }
}

async function refreshPrints() {
  if (typeof window.attendance.listPrints !== "function") return;
  const gen = ++printsGen;
  const students = await window.attendance.listPrints(printsSearch.value);
  if (gen !== printsGen || printsPage.hidden) return;
  renderPrints(Array.isArray(students) ? students : []);
}

async function removePrints(student) {
  if (deletingPrints) return;
  if (typeof window.attendance.deleteStudentPrints !== "function") {
    error.hidden = false;
    error.textContent = translate("Close the app and open it again, then delete the fingerprints.");
    return;
  }
  const accepted = await askConfirm({
    title: "Delete this student's fingerprints?",
    name: student.studentName || student.studentId,
    detail: "Remove this student's saved fingerprints from this computer.",
    confirmLabel: "Delete fingerprints",
  });
  if (!accepted) return;
  deletingPrints = true;
  for (const button of printsList.querySelectorAll("button")) button.disabled = true;
  try {
    const result = await window.attendance.deleteStudentPrints(student.key);
    if (!result?.ok && result?.error) {
      error.hidden = false;
      error.textContent = translate(result.error);
    } else {
      error.hidden = true;
    }
  } finally {
    deletingPrints = false;
    await refreshPrints();
  }
}

printsSearch.addEventListener("input", () => {
  refreshPrints();
});
update.addEventListener("click", async () => {
  update.disabled = true;
  try {
    const result = await window.attendance.updateAction();
    if (!result?.ok && result?.error) {
      error.hidden = false;
      error.textContent = translate(result.error);
    }
  } catch (err) {
    error.hidden = false;
    error.textContent = translate("Update check failed.");
  } finally {
    update.disabled = false;
  }
});
updateDialogAction.addEventListener("click", async () => {
  updateDialogAction.disabled = true;
  await window.attendance.updateAction();
  updateDialogAction.disabled = false;
});
updateDialogClose.addEventListener("click", () => { updateDialog.hidden = true; });
cancel.addEventListener("click", () => window.attendance.closeSettings());
testModeProgress.addEventListener("cancel", (event) => event.preventDefault());
testModeSwitch.addEventListener("change", async () => {
  const enabled = testModeSwitch.checked;
  testModeSwitch.checked = Boolean(lastState?.testMode);
  switchingTestMode = true;
  testModeSwitch.disabled = true;
  testModeProgress.showModal();
  try {
    const result = await window.attendance.setTestMode(enabled);
    if (!result?.ok) {
      error.hidden = false;
      error.textContent = translate(result?.error || "Could not change test mode.");
    }
  } catch {
    error.hidden = false;
    error.textContent = translate("Could not change test mode.");
  } finally {
    testModeProgress.close();
    switchingTestMode = false;
    testModeSwitch.disabled = false;
    testModeSwitch.checked = Boolean(lastState?.testMode);
  }
});
document.querySelector("#clear-prints").addEventListener("click", async () => {
  const button = document.querySelector("#clear-prints");
  if (typeof window.attendance.clearFingerprints !== "function") {
    error.hidden = false;
    error.textContent = translate("Close the app and open it again, then delete the fingerprints.");
    return;
  }
  const accepted = await askConfirm({
    title: "Delete all fingerprints?",
    detail: "Remove all saved fingerprints from this computer.",
    confirmLabel: "Delete fingerprints",
  });
  if (!accepted) return;
  button.disabled = true;
  try {
    const result = await window.attendance.clearFingerprints();
    if (!result?.ok && result?.error) {
      error.hidden = false;
      error.textContent = translate(result.error);
    }
  } finally {
    button.disabled = false;
  }
});
document.querySelector("#save").addEventListener("click", async () => {
  const save = document.querySelector("#save");
  save.disabled = true;
  const result = await window.attendance.saveConfig({
    zk4500Cli: document.querySelector("#cfg-exe").value,
    updateChannel: document.querySelector('[data-track][aria-pressed="true"]')?.dataset.track || "stable",
  });
  save.disabled = false;
  if (!result?.ok && result?.error) {
    error.hidden = false;
    error.textContent = translate(result.error);
  }
});
for (const button of document.querySelectorAll("[data-track]")) button.addEventListener("click", () => {
  for (const candidate of document.querySelectorAll("[data-track]")) candidate.setAttribute("aria-pressed", String(candidate === button));
});
for (const [selector, action] of [
  ["#sign-in-ashbal", "signInAshbal"],
  ["#cancel-ashbal-sign-in", "cancelAshbalSignIn"],
  ["#sign-out-ashbal", "signOutAshbal"],
]) {
  document.querySelector(selector).addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await window.attendance[action](); }
    catch {
      error.hidden = false;
      error.textContent = translate("Restart Masjid Attendance and try Ashbal sign-in again.");
    }
    finally { button.disabled = false; }
  });
}
for (const button of document.querySelectorAll("[data-pick]")) {
  button.addEventListener("click", async () => {
    const picked = await window.attendance.pickFile(button.dataset.pick);
    if (picked) document.querySelector(`#${button.dataset.target}`).value = picked;
  });
}

function chooseLang(lang) {
  setLang(lang);
  setLanguage(lang);
  if (!printsPage.hidden) refreshPrints();
  if (lastState) render(lastState);
}

function renderManualList(students) {
  manualList.replaceChildren();
  for (const student of students) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const name = document.createElement("span");
    name.dir = "auto";
    name.textContent = student.studentName || student.studentId || translate("Student");
    const sub = document.createElement("span");
    sub.className = "sub";
    sub.dir = "ltr";
    sub.textContent = student.studentId;
    button.append(name, sub);
    button.addEventListener("click", () => confirmManual(student));
    item.append(button);
    manualList.append(item);
  }
}

async function refreshManual() {
  clearTimeout(manualSearchTimer);
  const gen = ++manualGen;
  rosterActions.hidden = false;
  manualList.replaceChildren();
  manualEmpty.hidden = false;
  manualEmpty.textContent = translate("Searching students…");
  rosterPrev.disabled = true;
  rosterNext.disabled = true;
  const result = await window.attendance.studentRoster({ query: manualSearch.value, page: rosterPage });
  if (gen !== manualGen || manualPick.hidden) return;
  const students = result?.students || [];
  const problem = result?.error || "";
  manualEmpty.hidden = students.length !== 0 && !problem;
  manualEmpty.textContent = translate(problem || "No matching students");
  renderManualList(problem ? [] : students);
  rosterPrev.disabled = rosterPage <= 1;
  rosterNext.disabled = !result?.hasNext;
}

async function confirmManual(student) {
  const accepted = await askConfirm({
    title: "Student details",
    name: student.studentName || "",
    id: student.studentId,
    canConfirm: Boolean(student.studentId),
    confirmLabel: "Mark present",
    tone: "primary",
  });
  if (!accepted) return;
  closeManualPick();
  const result = await window.attendance.markPresent(student.studentId);
  if (!result?.ok && result?.error) {
    error.hidden = false;
    error.textContent = translate(result.error);
  }
}

markManual.addEventListener("click", () => {
  manualSearch.focus();
  searchAttendance();
});
manualSearch.addEventListener("input", () => {
  manualPick.hidden = false;
  rosterPage = 1;
  manualGen += 1;
  manualList.replaceChildren();
  rosterPrev.disabled = true;
  rosterNext.disabled = true;
  clearTimeout(manualSearchTimer);
  manualSearchTimer = setTimeout(refreshManual, 350);
});
rosterPrev.addEventListener("click", () => { rosterPage -= 1; void refreshManual(); });
rosterNext.addEventListener("click", () => { rosterPage += 1; void refreshManual(); });

function searchAttendance() {
  clearTimeout(manualSearchTimer);
  manualPick.hidden = false;
  void refreshManual();
}

manualSearch.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  searchAttendance();
});

document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || event.repeat ||
      document.querySelector("#confirm, dialog[open], #update-dialog:not([hidden])")) return;
  if (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
    const currentSearch = !pending.hidden ? search : !printsPage.hidden ? printsSearch : !ready.hidden ? manualSearch : null;
    if ((event.code === "KeyF" || event.key.toLowerCase() === "f") && currentSearch && !currentSearch.disabled) {
      event.preventDefault();
      currentSearch.focus();
      currentSearch.select();
    } else if ((event.code === "Comma" || event.key === ",") && !settings.hidden) {
      event.preventDefault();
      settings.click();
    }
  } else if (event.key === "Escape" && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
    if (!ready.hidden && !manualPick.hidden) {
      event.preventDefault();
      closeManualPick();
      manualSearch.focus();
      return;
    }
    const close = !dashboardView.hidden ? dashboardClose : !config.hidden && !cancel.hidden ? cancel :
      !printsPage.hidden ? attendance : null;
    if (close) {
      event.preventDefault();
      close.click();
    }
  }
});

for (const button of document.querySelectorAll("[data-lang]")) {
  button.addEventListener("click", () => chooseLang(button.dataset.lang));
}

for (const button of document.querySelectorAll("[data-font]")) {
  button.addEventListener("click", () => setFont(button.dataset.font));
}

applyDom();
window.attendance.onState(render);
window.attendance.getState().then(render);

