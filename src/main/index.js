import { access, copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { app, BrowserWindow, Menu, dialog, ipcMain, net, powerMonitor, protocol, safeStorage, shell } from "electron";
import electronUpdater from "electron-updater";
import {
  ASHBAL_ISSUER, LOCAL_ASHBAL_ISSUER, createStudentWithAshbal, listAshbalEnrollmentTeachers, signInWithAshbal,
} from "../ashbal-oauth.mjs";
import { syncAshbalCourses } from "../ashbal-courses.mjs";
import { readCourseRoster, searchRoster } from "../course-roster.mjs";
import { attendanceOwner, attendancePriors, checkInIdentity, createAshbalAccountStore, createAttendanceStore, summarizeAttendance } from "../attendance-storage.mjs";
import { developmentConfigOptions, legacyUserDataPath, loadConfig, scannerExeInResources } from "../config.mjs";
import { createCredentialStore, credentialFile } from "../credentials.mjs";
import { createGoogle } from "../google.mjs";
import { appLogFile, startAppLog } from "../log.mjs";
import { backupPrints, readPrintBackup } from "../print-backup.mjs";
import { updaterErrorDetails, updaterInfoDetails, updaterShouldOffer } from "../update.mjs";
import { appendScanTrace, beginScanAttempt, mergeCapturedFiles, planScanRetry, runIdentify, stopScannerWorker, SCAN_OUTAGE_MESSAGE, SCAN_RETRY_PAUSE_MS } from "../scan.mjs";
import { createHmac, randomUUID } from "node:crypto";
import {
  canonicalAshbalStudentId, canonicalPrintStudentId, captureScreen, clearFingerprints, outboxDay,
  createFingerprintSearch, dropPrintEnrollment, fingerprintPhotoPath, loadIndex, pendingPath, personOnList,
  planBatchFiles, planStudentPrintDelete, putStudent, saveIndex, studentsWithPrints,
  enrollmentTemplateFile, indexStudentTemplates, studentDisplayName, studentKey, templatePath, writeLog,
} from "../store.mjs";

const mainDir = path.dirname(fileURLToPath(import.meta.url));
app.disableHardwareAcceleration();
const { autoUpdater } = electronUpdater;
let localEnvironment = "prod";
let switchingEnvironment = false;
let environmentRequest = null;
const activeRequests = new Set();
startAppLog(undefined, () => localEnvironment === "prod");

const UPDATE_CHECK_ERROR = "Update check failed.";
const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const UPDATE_DOWNLOAD_RETRY_MS = 5_000;
const UPDATE_CHECK_COOLDOWN_MS = 60 * 1000;

protocol.registerSchemesAsPrivileged([
  { scheme: "print", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

let allowedImage = "";
const galleryKey = randomUUID();
let galleryPhotos = new Map();
let printInventory;
let batchImages = [];
let batchTokens = [];

let win = null;
let currentConfig = null;
let cached = {};
let pending = null;
let batch = [];
let collecting = false;
let pause = false;
let savedScreen = null;
let generation = 0;
let scannerDelay = new AbortController();
let nextScanAt = 0;
let activeScan = null;
let loopDone = Promise.resolve();
let appRunning = true;
let quitRequested = false;
let installUpdateOnQuit = false;
let printsEpoch = 0;
let lock = Promise.resolve();
let scannerReady = true;
let scanFailStreak = 0;
let updateProgressLog = -1;
let lastUpdateCheck = -Infinity;

const updateState = {
  enabled: app.isPackaged,
  status: app.isPackaged ? "idle" : "unavailable",
  version: "",
  progress: 0,
  error: "",
};
const masjidDir = path.join(homedir(), "Masjid");
let { accountStore, attendanceStore } = environmentStores(localEnvironment);

function ashbalIssuer(environment = localEnvironment) {
  return environment === "dev" ? LOCAL_ASHBAL_ISSUER : ASHBAL_ISSUER;
}

function environmentStores(environment) {
  const dir = path.join(masjidDir, environment === "dev" ? "dev" : "v1", "config");
  return {
    accountStore: createAshbalAccountStore(path.join(dir, "ashbal-account.enc"), safeStorage, ashbalIssuer(environment)),
    attendanceStore: createAttendanceStore(path.join(dir, "local-attendance.json")),
  };
}
let ashbalAccount = null;
let courseSync;
let attendanceContext = 0;
let rosterRevision = 0;
let batchOrigin;
let accountOwner = null;
let signInAttempt = null;
let studentCreationAttempt = null;
let profileLookup;
let present = [];
let printBackupPending = false;
let printBackupRunning = false;
let printBackupError = false;

function hasAshbalSync() {
  return Boolean(ashbalAccount?.courseRefreshToken && Array.isArray(ashbalAccount.courses) &&
    ashbalAccount.attendanceSync && ashbalAccount.studentProfiles);
}

function publishAccount(message = "") {
  publish({
    ashbal: {
      name: ashbalAccount?.name || "",
      courses: ashbalAccount?.courses || [],
      syncEnabled: hasAshbalSync(),
      courseId: ashbalAccount?.courseId || "",
      canOpenAshbalCourse: Boolean(canonicalAshbalStudentId(ashbalAccount?.courseId)),
      attendanceContext,
      rosterRevision,
      signingIn: Boolean(signInAttempt),
      message,
    },
  });
}

function stopCourseSync() {
  courseSync?.stop();
  courseSync = undefined;
}

function currentRoster() {
  const account = ashbalAccount;
  return hasAshbalSync() && account.courseId ? account.rosters?.[account.courseId] : undefined;
}

function startCourseSync() {
  stopCourseSync();
  if (!ashbalAccount?.courseRefreshToken) return;
  const store = attendanceStore;
  const owner = accountOwner;
  courseSync = syncAshbalCourses({
    issuer: ashbalIssuer(),
    refreshToken: ashbalAccount.courseRefreshToken,
    retryKey: ashbalAccount.courseRetryKey,
    fetch: (url, options) => net.fetch(url, options),
    refreshDashboard: () => publish({ syncRevision: (state.syncRevision ?? 0) + 1 }),
    refreshRoster: async (read, signal) => {
      const courseId = ashbalAccount?.courseId;
      const context = attendanceContext;
      if (!courseId || !hasAshbalSync() || switchingEnvironment || signal.aborted) return;
      const rows = readCourseRoster(await read("attendance-roster", "courseId", courseId, signal), courseId);
      if (!rows) return;
      await exclusive(async () => {
        if (signal.aborted || switchingEnvironment || context !== attendanceContext || !hasAshbalSync()) return;
        // A restart may already have the updated roster cached but still have
        // rejected marks from before enrollment. Only trust a fresh response.
        if (present.some(person => ["problem", "ineligible"].includes(person.ashbalSync))) {
          const records = await store.retryEnrolledCheckIns(owner, courseId, rows);
          if (records) {
            courseSync?.refresh();
            await publishAttendance(undefined, records);
          }
        }
        if (JSON.stringify(rows) === JSON.stringify(currentRoster())) return;
        const account = { ...ashbalAccount, rosters: { ...ashbalAccount.rosters, [courseId]: rows } };
        await accountStore.save(account, signal);
        signal.throwIfAborted();
        ashbalAccount = account;
        rosterRevision++;
        cached = {};
        publishAccount();
      });
    },
    syncCheckIns: ashbalAccount.attendanceSync ? async (send, signal, resolveStudent) => {
      if (currentConfig && !signal.aborted && !switchingEnvironment) {
        await recoverCourseMarks(store, owner, signal, resolveStudent).catch(() => undefined);
      }
      const operations = await store.pendingCheckIns(owner);
      await syncCourseOperations(operations, send, store, owner, signal);
    } : undefined,
    saveRefreshToken: (courseRefreshToken, signal, courseRetryKey) => exclusive(async () => {
      signal.throwIfAborted();
      const account = { ...ashbalAccount, courseRefreshToken, courseRetryKey };
      await accountStore.save(account, signal);
      signal.throwIfAborted();
      ashbalAccount = account;
    }),
    updateCourses: (courses, signal) => exclusive(async () => {
      signal.throwIfAborted();
      if (JSON.stringify(ashbalAccount.courses) === JSON.stringify(courses)) return;
      const courseId = selectedCourse(courses, ashbalAccount.courseId);
      const rosters = Object.fromEntries(Object.entries(ashbalAccount.rosters ?? {})
        .filter(([id]) => courses.some(course => course.id === id)));
      const account = { ...ashbalAccount, courses, courseId, rosters };
      await accountStore.save(account, signal);
      signal.throwIfAborted();
      if (ashbalAccount.courseId === courseId) ashbalAccount = account;
      else {
        await setAccount(account);
        courseSync?.refresh();
      }
      publishAccount();
    }),
    endAccess: (signal) => exclusive(async () => {
      signal.throwIfAborted();
      const { name, sub, issuer } = ashbalAccount;
      const account = { name, sub, issuer };
      try { await accountStore.save(account, signal); }
      finally {
        if (!signal.aborted) {
          courseSync = undefined;
          await setAccount(account);
          publishAccount();
        }
      }
    }),
  });
}

async function syncCourseOperations(operations, send, store, owner, signal) {
  let statuses = new Map();
  let checkpoint = performance.now();
  async function saveResults() {
    if (!statuses.size) return;
    const saved = statuses;
    statuses = new Map();
    await exclusive(async () => {
      if (signal.aborted || switchingEnvironment || owner !== accountOwner || store !== attendanceStore) return;
      const records = await store.settleCheckIns(owner, saved).catch(error => {
        console.error("Could not save Ashbal sync progress.", error.code || error.name);
        throw error;
      });
      if (records) await publishAttendance(undefined, records, true);
    });
    checkpoint = performance.now();
  }
  // Keep requests in order so an undo always follows its original check-in.
  // After interruption, unsaved responses can be requested again by operation ID.
  try {
    for (const operation of operations) {
      if (signal.aborted || switchingEnvironment) break;
      const status = await send(operation);
      if (!status) break;
      statuses.set(operation.id, status);
      if (statuses.size >= 24 || performance.now() - checkpoint >= 150) await saveResults();
    }
  } finally {
    await saveResults();
  }
}

async function recoverCourseMarks(store, owner, signal, resolveStudent) {
  const marks = await store.unresolvedCheckIns(owner, ashbalAccount.courses);
  if (!marks.length || signal.aborted) return;
  const config = currentConfig;
  const roster = await localStudents(config);
  let lookupUnavailable = false;
  for (const mark of marks) {
    if (signal.aborted || switchingEnvironment || config !== currentConfig) return;
    const { id, name } = checkInIdentity(mark, roster);
    if (!id && mark.ashbalSync === "review") continue;
    let resolved = id;
    if (!id && name) {
      if (!ashbalAccount.studentProfiles || lookupUnavailable) continue;
      resolved = await resolveStudent(mark.courseId, name).catch(() => undefined);
      if (resolved === undefined) {
        lookupUnavailable = true;
        continue;
      }
    }
    await exclusive(async () => {
      if (signal.aborted || switchingEnvironment || config !== currentConfig || owner !== accountOwner) return;
      // Prioritize an explicit link and reject roster changes during lookup.
      const current = checkInIdentity(mark, await localStudents(config));
      const studentId = current.id || (current.name === name ? resolved : null);
      if (!await store.resolveCheckIn(mark, studentId)) return;
      await publishAttendance();
      if (mark.courseId === ashbalAccount.courseId && state.lastMatch?.localId === mark.studentId) {
        publishStudentMatch({ ...mark, ashbalStudentId: studentId }, state.lastMatch.at);
      }
    });
  }
}

function selectedCourse(courses, preferred) {
  return courses.find(({ id }) => id === preferred)?.id ?? courses[0]?.id;
}

async function setAccount(identity) {
  clearProfileLookup();
  attendanceContext += 1;
  ashbalAccount = identity?.courses
    ? { ...identity, courseId: selectedCourse(identity.courses, identity.courseId) } : identity;
  accountOwner = identity ? attendanceOwner(identity) : null;
  cached = {};
  publish({ lastMatch: null, present: [], dashboard: [], legacyDashboard: [], scanFeedback: null, pendingAshbalChanges: null });
  await publishAttendance().catch(() => publish({ error: "Could not read local attendance." }));
}

async function localStudents(config) {
  const index = await loadIndex(config.fingerprintDir);
  return Object.values(index.students).filter((student) => canonicalPrintStudentId(student.studentId));
}

let state = {
  appVersion: app.getVersion(),
  localEnvironment,
  phase: "ready",
  headline: "Place a finger",
  detail: "Listening",
  trace: [],
  lastMatch: null,
  scanImage: "",
  scanImages: [],
  error: "",
  fingerprintDir: "",
  config: null,
  canCloseSettings: false,
  enroll: null,
  present: null,
  dashboard: [],
  update: updateState,
};

function publishUpdate(patch) {
  Object.assign(updateState, patch);
  publish({ update: { ...updateState } });
}

function configureAutoUpdater() {
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.disableWebInstaller = true;
  // Reuse the cached NSIS installer. electron-updater verifies the result and falls back to a full download.
  autoUpdater.disableDifferentialDownload = false;
  console.info("updater configured", {
    currentVersion: app.getVersion(),
    feedFile: "latest.yml",
    allowPrerelease: autoUpdater.allowPrerelease,
  });
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;
  configureAutoUpdater();
  // Start downloads ourselves only after the stable release check below.
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on("checking-for-update", () => {
    console.info("updater checking", { allowPrerelease: autoUpdater.allowPrerelease, feedFile: "latest.yml" });
  });
  autoUpdater.on("update-available", (info) => {
    if (!updaterShouldOffer({ currentVersion: app.getVersion(), nextVersion: info.version })) {
      console.info("updater ignored older feed", updaterInfoDetails(info));
      publishUpdate({ status: "up-to-date", version: "", progress: 0, error: "" });
      return;
    }
    console.info("updater update available", updaterInfoDetails(info));
    void downloadUpdate(info.version);
  });
  autoUpdater.on("update-not-available", (info) => {
    console.info("updater up to date", updaterInfoDetails(info));
    publishUpdate({ status: "up-to-date", version: "", progress: 0, error: "" });
  });
  autoUpdater.on("download-progress", (progress) => {
    const percent = Math.min(99, Math.round(progress.percent || 0));
    if (updateState.progress === percent) return;
    if (percent === 0 || percent >= 100 || percent >= updateProgressLog + 25) {
      updateProgressLog = percent;
      console.info("updater download progress", { percent, transferred: progress.transferred, total: progress.total });
    }
    publishUpdate({ status: "downloading", progress: percent, error: "" });
  });
  autoUpdater.on("error", (error) => {
    console.error("updater event failed", updaterErrorDetails(error));
  });
}

async function checkForUpdates({ background = false } = {}) {
  if (!app.isPackaged) return { ok: false, error: "Updates are available in installed builds." };
  const { status, error: previousError } = updateState;
  if (quitRequested || switchingEnvironment || ["checking", "downloading", "downloaded"].includes(status)) {
    return { ok: true };
  }
  // Coalesce focus, resume and timer checks.
  const now = performance.now();
  if (background && now - lastUpdateCheck < UPDATE_CHECK_COOLDOWN_MS) {
    return { ok: true };
  }
  lastUpdateCheck = now;
  try {
    console.info("updater check requested", { currentVersion: app.getVersion(), background });
    publishUpdate({ status: "checking", error: "" });
    await autoUpdater.checkForUpdates();
    console.info("updater check completed", { status: updateState.status, version: updateState.version || "" });
    return { ok: true };
  } catch (error) {
    console.error("updater check failed", updaterErrorDetails(error));
    publishUpdate(background
      ? { status, error: previousError }
      : { status: "error", error: UPDATE_CHECK_ERROR });
    return { ok: false, error: UPDATE_CHECK_ERROR };
  }
}

async function downloadUpdate(version, retry = true) {
  if (quitRequested) return;
  try {
    updateProgressLog = -1;
    publishUpdate({ status: "downloading", version, progress: 0, error: "" });
    console.info("updater download requested", { version });
    await autoUpdater.downloadUpdate();
    // The updater emits update-downloaded before it finishes persisting its blockmap cache.
    publishUpdate({ status: "downloaded", progress: 100 });
    console.info("updater download completed", { version: updateState.version });
  } catch (error) {
    console.error("updater download failed", updaterErrorDetails(error));
    // Retry once promptly, then let the next check refresh the feed and try again.
    if (retry) {
      setTimeout(() => void downloadUpdate(version, false), UPDATE_DOWNLOAD_RETRY_MS).unref();
    } else {
      publishUpdate({ status: "idle", version: "", progress: 0, error: "" });
    }
  }
}

function installUpdate() {
  if (quitRequested || updateState.status !== "downloaded") return { ok: true };
  if (pending) return { ok: false, error: "Finish the current scan before installing the update." };
  installUpdateOnQuit = true;
  app.quit();
  return { ok: true };
}

function configOptions() {
  if (!app.isPackaged) return developmentConfigOptions({
    projectDir: app.getAppPath(),
    userData: app.getPath("userData"),
    localAppData: process.env.LOCALAPPDATA,
  });
  const bundled = scannerExeInResources(process.resourcesPath);
  return { cwd: app.getPath("userData"), scannerDefault: bundled, scannerFallback: bundled };
}

function advanceScannerGeneration() {
  activeScan?.controller.abort();
  scannerDelay.abort();
  scannerDelay = new AbortController();
  return ++generation;
}

async function waitForScanner(ms, signal) {
  try { await delay(ms, undefined, { signal }); }
  catch (error) {
    if (error.name !== "AbortError") throw error;
  }
}

function exclusive(fn) {
  const run = lock.then(fn, fn);
  lock = run.then(
    () => {},
    () => {},
  );
  return run;
}

function publish(patch, gen) {
  if (gen !== undefined && gen !== generation) return;
  if (state.phase === "prints" && patch.phase && patch.phase !== "prints") clearPrintInventory();
  state = { ...state, ...patch };
  if (win && !win.isDestroyed()) win.webContents.send("state", state);
}

function publicConfig(config) {
  return { zk4500Cli: config.zk4500Cli, fingerprintDir: config.fingerprintDir };
}

function environmentConfig(config, environment = localEnvironment) {
  if (environment === "prod") return config;
  return { ...config, fingerprintDir: path.join(masjidDir, "dev", "fingerprints"), fingerprintSheetGid: null };
}

async function writeConfigFile(config, patch) {
  let file = {};
  try {
    file = JSON.parse((await readFile(config.configPath, "utf8")).replace(/^\uFEFF/, ""));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  const next = { ...file, ...patch };
  delete next.private_key;
  delete next.driveFolderId;
  delete next.driveSync;
  await mkdir(path.dirname(config.configPath), { recursive: true });
  const temp = `${config.configPath}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  await rename(temp, config.configPath);
}

function clearProfileLookup() {
  profileLookup?.controller.abort();
  profileLookup = undefined;
}

function publishStudentMatch(student, at, patch = {}, gen) {
  if (gen !== undefined && gen !== generation) return;
  const mark = present.find(person => person.studentId === student.studentId);
  const studentId = canonicalAshbalStudentId(student.studentId) || canonicalAshbalStudentId(student.ashbalStudentId) ||
    canonicalAshbalStudentId(mark?.ashbalStudentId);
  const lastMatch = { studentName: studentDisplayName(student), at, ashbalStudentId: studentId, localId: student.studentId };
  if (!ashbalAccount?.studentProfiles || !studentId) {
    clearProfileLookup();
    if (accountOwner && !studentId && canonicalPrintStudentId(student.studentId)) {
      lastMatch.profileStatus = mark?.ashbalSync === "resolving" ? "resolving" : "unlinked";
    }
    publish({ ...patch, lastMatch }, gen);
    return;
  }
  if (profileLookup?.studentId === studentId && Date.now() - profileLookup.requestedAt < 60_000) {
    publish({ ...patch, lastMatch: { ...lastMatch, ...profileLookup.display } }, gen);
    return;
  }
  clearProfileLookup();
  const controller = new AbortController();
  const lookup = { controller, studentId, requestedAt: Date.now(), display: { profileStatus: "loading" } };
  profileLookup = lookup;
  publish({ ...patch, lastMatch: { ...lastMatch, ...lookup.display } }, gen);
  void (async () => {
    const profile = await courseSync?.loadStudentProfile(studentId, controller.signal).catch(() => undefined);
    if (profileLookup !== lookup || !state.lastMatch) return;
    lookup.display = profile ? { profileStatus: "ready", profile } : { profileStatus: "unavailable" };
    if (!profile) lookup.requestedAt = 0;
    publish({ lastMatch: { ...state.lastMatch, ...lookup.display } });
  })();
}

async function openAshbalPage(view, id, context) {
  const courseId = canonicalAshbalStudentId(ashbalAccount?.courseId);
  const targetId = canonicalAshbalStudentId(id);
  const currentId = view === "student" ? state.lastMatch?.ashbalStudentId : courseId;
  if (!accountOwner || context !== attendanceContext || !targetId || targetId !== currentId) {
    return { ok: false, error: "The attendance context changed. Try again." };
  }
  const url = new URL("/", ashbalIssuer());
  url.search = new URLSearchParams({
    page: "app",
    tab: view === "reports" ? "summary" : "attendance",
    ...(view === "student" && { view: "student", student: targetId }),
    ...(courseId && { course: courseId }),
  });
  try {
    await shell.openExternal(url.href);
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not open Ashbal in your browser." };
  }
}

async function loadAshbalDashboard(id, context) {
  const courseId = canonicalAshbalStudentId(id);
  const sync = courseSync;
  if (!sync || !courseId || context !== attendanceContext ||
      courseId !== canonicalAshbalStudentId(ashbalAccount?.courseId)) return { ok: false };
  const days = await sync.loadCourseDashboard(courseId).catch(() => undefined);
  if (!days || sync !== courseSync || context !== attendanceContext) return { ok: false };
  const today = outboxDay(new Date());
  return { ok: true, days, todayCount: days.find(day => day.label === today)?.count ?? 0 };
}

async function publishAttendance(now, savedRecords, syncCompleted = false) {
  const owner = accountOwner;
  const store = attendanceStore;
  const courseId = ashbalAccount?.courseId;
  const context = attendanceContext;
  const records = owner ? savedRecords ?? await store.read() : [];
  if (store !== attendanceStore || context !== attendanceContext) return;
  const courseRecords = records.filter((entry) => entry.courseId === courseId);
  const today = outboxDay(now ?? new Date());
  const summary = summarizeAttendance(courseRecords, owner, now);
  present = summary.present;
  publish({
    ...summary,
    // The account queue includes prior days, other courses and undos no longer visible in Today.
    pendingAshbalChanges: records.reduce((total, row) => row.owner === owner
      ? total + (row.ashbalQueue?.length ?? 0) + Number(row.ashbalSync === "resolving") : total, 0),
    ...(syncCompleted && { syncRevision: (state.syncRevision ?? 0) + 1 }),
    legacyDashboard: courseId
      ? summarizeAttendance(records.filter(entry => !entry.courseId), owner, now).dashboard : [],
    ashbalUndoIssue: courseRecords.some((entry) =>
      entry.owner === owner && entry.kind === "absent" && ["problem", "rejected"].includes(entry.ashbalSync) && outboxDay(entry.at) === today),
  });
  return records;
}

async function recordAttendance(id, kind, at, name, syncOptions, currentRecords) {
  const records = await attendanceStore.mark({
    studentId: id, studentName: name, kind, at, owner: accountOwner, courseId: ashbalAccount?.courseId,
  }, syncOptions, currentRecords);
  if (syncOptions) courseSync?.refresh();
  await publishAttendance(undefined, records);
}

async function acceptPresent(student, at = new Date().toISOString()) {
  const id = canonicalPrintStudentId(student?.studentId);
  if (!id) return { op: "missing-id" };
  if (!accountOwner) throw new Error("Sign in with Ashbal to record attendance.");
  if (!ashbalAccount.courseId) throw new Error(hasAshbalSync()
    ? "No courses are available to this Ashbal account." : "Reconnect Ashbal in Settings to enable sync.");
  const syncCourse = ashbalAccount?.attendanceSync && ashbalAccount.courseId;
  const checkInStudentId = syncCourse && (canonicalAshbalStudentId(id) || canonicalAshbalStudentId(student.ashbalStudentId));
  const records = await publishAttendance(new Date(at));
  const existing = present.find((person) => person.studentId === id ||
    (checkInStudentId && person.ashbalStudentId === checkInStudentId));
  if (existing && !(checkInStudentId && !["pending", "synced", "unchanged"].includes(existing.ashbalSync))) {
    return { op: "already-present" };
  }
  // A retry through the roster can refer to an existing local fingerprint alias.
  await recordAttendance(existing?.studentId ?? id, "present", at, student.studentName, {
    checkInStudentId, needsAshbalLink: !checkInStudentId,
  }, records);
  return { op: "update" };
}

async function acceptAbsent(input) {
  if (!accountOwner) return { ok: false, error: "Sign in with Ashbal to record attendance." };
  if (input?.context !== undefined && input.context !== attendanceContext) return { ok: false, error: "The attendance context changed. Try again." };
  const at = new Date().toISOString();
  const records = await publishAttendance(new Date(at));
  const person = personOnList(present, input);
  if (!person) return { ok: false, error: "That student is not on today's list." };
  await recordAttendance(person.studentId, "absent", at, person.name, { undoCheckIn: true }, records);
  return { ok: true };
}

function markDetail(plan) {
  if (plan.op === "update") return "Attendance recorded.";
  if (plan.op === "already-present") return "Already here today.";
  if (plan.op === "missing-id") return "This student has no ID.";
  return plan.error || "";
}

function showPending(gen, reason = "") {
  cached = {};
  publish({ phase: "pending", headline: "New fingerprint", detail: reason || "Choose who this print belongs to.", error: "", canCloseSettings: true, enroll: null }, gen);
}

async function restorePending(config, gen) {
  const index = await loadIndex(config.fingerprintDir);
  try {
    await access(pendingPath(config.fingerprintDir));
  } catch {
    pending = null;
    if (index.pending) {
      index.pending = null;
      await saveIndex(config.fingerprintDir, index);
    }
    return;
  }
  pending = { ...index.pending, capturedAt: index.pending?.capturedAt || new Date().toISOString() };
  publish({ phase: "pending", headline: "New fingerprint", detail: "Choose who this print belongs to.", canCloseSettings: true, enroll: null }, gen);
}

function scanImageUrl() {
  return allowedImage ? `print://scan/finger.jpg?t=${Date.now()}` : "";
}

function batchImageUrls() {
  return batchImages.map((file, index) => file && `print://scan/${index}.jpg?t=${batchTokens[index]}`).filter(Boolean);
}

/** One kept print stays the single picture. Two or more become the gallery. */
function publishedImages(fallback = "") {
  const urls = batchImageUrls();
  if (urls.length > 1) return { scanImage: urls.at(-1), scanImages: urls };
  if (urls.length === 1) return { scanImage: urls[0], scanImages: [] };
  return { scanImage: fallback, scanImages: [] };
}

function clearBatchImages() {
  batchImages = [];
  batchTokens = [];
}

function scanImageDirectory() {
  return localEnvironment === "dev" ? path.join(masjidDir, "dev", "scans") : app.getPath("userData");
}

/** Serves a stored scan only. The URL picks a slot; it never names a filesystem path. */
function printFile(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "";
  }
  if (url.hostname === "gallery") {
    const photo = galleryPhotos.get(url.pathname);
    return state.phase === "prints" && !switchingEnvironment && photo?.config === currentConfig ? photo.file : "";
  }
  if (url.hostname !== "scan") return "";
  const name = url.pathname.slice(1);
  if (name === "finger.jpg") return allowedImage;
  const slot = /^(\d+)\.jpg$/.exec(name);
  if (!slot) return "";
  return batchImages[Number(slot[1])] || "";
}

async function keepScanImage(source) {
  if (!source) {
    allowedImage = "";
    return "";
  }
  const dest = path.join(scanImageDirectory(), "last-scan.jpg");
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(source, dest);
  allowedImage = dest;
  return scanImageUrl();
}

async function rememberBatchImage(source) {
  const slot = batchImages.length;
  batchImages.push("");
  batchTokens.push(Date.now());
  if (source) {
    try {
      const dir = path.join(scanImageDirectory(), "batch-scans");
      await mkdir(dir, { recursive: true });
      const dest = path.join(dir, `${slot}.jpg`);
      await copyFile(source, dest);
      batchImages[slot] = dest;
    } catch {
      console.error("Could not keep the scanner photo.");
    }
  }
}

function pushTrace(event, gen) {
  const trace = appendScanTrace(state.trace || [], event);
  const text = trace.at(-1) || "";
  if (text && text !== (state.trace || []).at(-1)) console.log(text);
  // Keep the result through the retry pause, then clear it before the next scan.
  publish({ trace, scanFeedback: event.type === "next" ? state.scanFeedback : null }, gen);
}

function noteScannerLine(line, gen) {
  if (line === "capture_success=True") pushTrace({ type: "captured" }, gen);
  else if (line.startsWith("image=")) pushTrace({ type: "image" }, gen);
  else if (line === "init=0") pushTrace({ type: "ready" }, gen);
  else if (line.startsWith("init=")) pushTrace({ type: "init", code: line.slice(5) }, gen);
  else if (line.startsWith("sensor_count=") && line !== "sensor_count=1") {
    pushTrace({ type: "init", code: `sensors ${line.slice(13)}` }, gen);
  }
}

function applyScanPlan(plan, gen) {
  scanFailStreak = plan.streak;
  if (plan.showError) {
    publish({ error: plan.message, headline: "Place a finger", detail: "Listening" }, gen);
    return;
  }
  if (state.error === SCAN_OUTAGE_MESSAGE) publish({ error: "" }, gen);
}

async function handleCapture(config, result, body, gen, scanImage) {
  if (!result.ok || result.timedOut || !body?.length) {
    if (!collecting) {
      allowedImage = "";
      publish({ scanImage: "", scanImages: [] }, gen);
    }
    const plan = planScanRetry({
      ok: result.ok && body?.length,
      timedOut: result.timedOut,
      exitCode: result.ok ? 1 : result.exitCode,
      streak: scanFailStreak,
    });
    applyScanPlan(plan, gen);
    if (plan.retryNow) console.log(`scanner retry ${plan.streak}`);
    return;
  }
  scanFailStreak = 0;
  if (collecting && body?.length) {
    batch.push(body);
    await rememberBatchImage(scanImage ? allowedImage : "");
    const count = batch.length;
    const onPicker = Boolean(pending);
    publish(
      {
        phase: onPicker ? "pending" : "ready",
        headline: onPicker ? "New fingerprint" : "Place a finger",
        detail: onPicker ? chooseDetail(count) : keptDetail(count),
        scanFeedback: "kept",
        enroll: enrollView(),
        ...publishedImages(scanImage),
        error: "",
      },
      gen,
    );
    return;
  }
  const index = await loadIndex(config.fingerprintDir);
  const decision = captureScreen(index.students, result);
  const name = studentDisplayName(decision.student);
  pushTrace(
    {
      type: "result",
      matched: Boolean(decision.attendance),
      name,
      score: decision.score ?? result.matchScore ?? 0,
      threshold: decision.threshold ?? result.matchThreshold ?? "",
    },
    gen,
  );
  console.log(
    `score ${decision.score ?? result.matchScore ?? ""} threshold ${decision.threshold ?? result.matchThreshold ?? ""} attendance=${decision.attendance} picker=${decision.picker}`,
  );
  if (decision.attendance) {
    const student = decision.student;
    const plan = await acceptPresent(student).catch((error) => ({ error: error.message }));
    const extra = markDetail(plan);
    const detail = name ? [`Matched ${name}`, extra].filter(Boolean).join(" ") : extra;
    const matchedAt = new Date().toISOString();
    publishStudentMatch(student, matchedAt,
      {
        phase: pause ? state.phase : "ready",
        headline: pause ? state.headline : "Place a finger",
        detail: pause ? state.detail : detail,
        scanImage,
        scanImages: [],
        error: plan.error || (plan.op === "missing-id" ? extra : ""),
        scanFeedback: plan.op === "update" || plan.op === "already-present" ? "matched" : null,
        present,
      },
      gen,
    );
    return;
  }
  if (!decision.picker) {
    allowedImage = "";
    publish({ scanImage: "", scanImages: [] }, gen);
    return;
  }
  await writeFile(pendingPath(config.fingerprintDir), body);
  if (!scanImage) allowedImage = "";
  index.pending = { capturedAt: new Date().toISOString(), owner: accountOwner, courseId: ashbalAccount?.courseId };
  await saveIndex(config.fingerprintDir, index);
  pending = index.pending;
  pause = false;
  console.log("new fingerprint, waiting for a student");
  publish(
    { phase: "pending", headline: "New fingerprint", detail: decision.reason || "Loading students…", scanImage, scanImages: [], error: "", enroll: null },
    gen,
  );
  showPending(gen, decision.reason);
}

async function oneScan(config, gen, signal) {
  const epoch = printsEpoch;
  let owner = accountOwner;
  let courseId = ashbalAccount?.courseId;
  const started = beginScanAttempt({ streak: scanFailStreak });
  scanFailStreak = started.streak;
  if (state.error === SCAN_OUTAGE_MESSAGE) publish({ error: "" }, gen);
  const outDir = await mkdtemp(path.join(tmpdir(), "attendance-scan-"));
  const startedAt = Date.now();
  let result = { ok: false, error: "Scanner did not run.", timedOut: false };
  let body = null;
  let scanImage = "";
  pushTrace({ type: "started", command: "identify", timeoutSeconds: config.scanTimeoutSeconds }, gen);
  let fingerSeen = false;
  // Keep the handle until lift, even after the prompt fires. Repeated touch
  // notifications for the same press must not restart "Hold still".
  let liftPrompt;
  const waiting = setInterval(() => {
    if (gen !== generation || liftPrompt) return;
    const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    pushTrace({ type: "waiting", elapsedSeconds }, gen);
  }, 1000);
  function stopPrompts() {
    clearTimeout(liftPrompt);
    clearInterval(waiting);
  }
  try {
    result = await runIdentify({
      signal,
      exe: config.zk4500Cli,
      launcher: config.scannerLauncher,
      timeoutSeconds: config.scanTimeoutSeconds,
      outDir,
      prefix: "scan",
      matchDir: path.join(config.fingerprintDir, "templates"),
      onLine: (line) => {
        if (line === "finger=detected" && !liftPrompt) {
          // A reader already waiting at sign-in can accept the first finger
          // for the newly selected course. Never move a scan between accounts.
          if (!fingerSeen && !owner) {
            owner = accountOwner;
            courseId = ashbalAccount?.courseId;
          }
          fingerSeen = true;
          pushTrace({ type: "finger" }, gen);
          // Keep the request alive. A late capture or a second touch can still succeed.
          liftPrompt = setTimeout(() => {
            if (!signal.aborted && gen === generation) pushTrace({ type: "retry" }, gen);
          }, 2_000);
        } else if (line === "finger=removed" && liftPrompt) {
          clearTimeout(liftPrompt);
          liftPrompt = undefined;
          pushTrace({ type: "removed" }, gen);
        } else if (line === "capture_success=True" || line.startsWith("error=")) {
          stopPrompts();
        }
        noteScannerLine(line, gen);
      },
    });
    if (signal.aborted) return;
    let names = [];
    try {
      names = await readdir(outDir);
    } catch {
      names = [];
    }
    result = mergeCapturedFiles(result, names.map((name) => path.join(outDir, name)));
    if (result.ok && result.templatePath) body = await readFile(result.templatePath);
    if (!switchingEnvironment && gen === generation && result.ok && result.imagePath) {
      try {
        scanImage = await keepScanImage(result.imagePath);
      } catch (err) {
        console.error(err.message);
      }
    }
  } catch (err) {
    result = { ok: false, timedOut: false, exitCode: 1, error: err.message };
  } finally {
    stopPrompts();
    await rm(outDir, { recursive: true, force: true });
  }
  if (signal.aborted || gen !== generation || !appRunning) return;
  const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
  if (result.killed) pushTrace({ type: "killed", elapsedSeconds }, gen);
  else if (!result.ok) pushTrace({ type: "exited", exitCode: result.exitCode, timedOut: Boolean(result.timedOut), fingerSeen, elapsedSeconds }, gen);
  await exclusive(async () => {
    if (switchingEnvironment || gen !== generation || epoch !== printsEpoch) return;
    if (owner !== accountOwner || courseId !== ashbalAccount?.courseId) return;
    if (pending && !collecting) return;
    await handleCapture(config, result, body, gen, scanImage);
  });
  pushTrace({ type: "next" }, gen);
  if (gen === generation && appRunning) nextScanAt = performance.now() + SCAN_RETRY_PAUSE_MS;
}

async function runLoop(config, gen) {
  const { signal } = scannerDelay;
  while (appRunning && gen === generation) {
    try {
      if (switchingEnvironment || pause || pending || !scannerReady) {
        await waitForScanner(300, signal);
        continue;
      }
      // Changing generations can wake the old loop, but still honors the reader's retry deadline.
      const remaining = nextScanAt - performance.now();
      if (remaining > 0) await waitForScanner(Math.ceil(remaining), signal);
      else {
        const controller = new AbortController();
        activeScan = { controller, done: oneScan(config, gen, controller.signal) };
        try { await activeScan.done; }
        finally { activeScan = null; }
      }
    } catch (err) {
      publish({ error: err.message }, gen);
      if (gen === generation) nextScanAt = performance.now() + SCAN_RETRY_PAUSE_MS;
    }
  }
}

function requestPrintBackup() {
  if (localEnvironment === "dev") return;
  printBackupPending = true;
  void syncPrintBackup();
}

async function syncPrintBackup() {
  const config = currentConfig;
  if (switchingEnvironment || !printBackupPending || printBackupRunning || !net.isOnline() ||
      !config?.logSpreadsheetId || config.fingerprintSheetGid == null) return;
  printBackupRunning = true;
  printBackupPending = false;
  try {
    const prints = await exclusive(() => config === currentConfig ? readPrintBackup(config.fingerprintDir) : []);
    if (prints.length && config === currentConfig) {
      const store = createCredentialStore({ file: credentialFile(config.fingerprintDir), encryption: safeStorage });
      const client = await createGoogle(config, await store.read());
      if (config === currentConfig) {
        const added = await backupPrints(client, config.logSpreadsheetId, config.fingerprintSheetGid, prints);
        if (added || printBackupError) console.log(`Fingerprint backup complete. Added ${added} samples.`);
      }
    }
    printBackupError = false;
  } catch {
    printBackupPending = true;
    if (!printBackupError) console.error("Fingerprint backup is waiting to sync. Check the Google account and fingerprint tab.");
    printBackupError = true;
  } finally {
    printBackupRunning = false;
    if (config !== currentConfig) printBackupPending = true;
    if (printBackupPending && !printBackupError) void syncPrintBackup();
  }
}

async function startLoop() {
  const previous = loopDone;
  const gen = advanceScannerGeneration();
  const dropGallery = batchImages.length > 0;
  publish({ trace: [], scanFeedback: null }, gen);
  batch = [];
  collecting = false;
  clearBatchImages();
  await previous.catch(() => {});
  if (gen !== generation) return;

  let config;
  try {
    config = environmentConfig(loadConfig(configOptions()));
  } catch (err) {
    publish({
      phase: "ready",
      headline: "Place a finger",
      detail: err.message,
      error: err.message,
      canCloseSettings: true,
      enroll: null,
      scanImages: [],
      ...(dropGallery ? { scanImage: "" } : {}),
    });
    return;
  }
  currentConfig = config;
  await exclusive(async () => writeLog(config.fingerprintDir, await loadIndex(config.fingerprintDir)));
  requestPrintBackup();
  await resumeScanner(config, gen, { restorePendingScan: true, ...(dropGallery ? { scanImage: "" } : {}) });
}

async function resumeScanner(config, gen, { restorePendingScan = false, ...view } = {}) {
  publish({
    ...view,
    phase: "ready",
    headline: "Place a finger",
    detail: "Listening",
    fingerprintDir: config.fingerprintDir,
    config: publicConfig(config),
    present,
    canCloseSettings: true,
    error: "",
    enroll: null,
    scanImages: [],
  });
  console.log("scanner screen");
  scannerReady = true;
  try {
    await access(config.zk4500Cli);
  } catch {
    scannerReady = false;
    publish({ detail: `Scanner CLI not found at ${config.zk4500Cli}` });
  }
  if (scannerReady && !config.scannerLauncher) {
    scannerReady = false;
    publish({ detail: "Scanner launcher missing. Install or rebuild the scanner package." });
  }
  if (restorePendingScan) await exclusive(async () => {
    if (gen === generation) await restorePending(config, gen);
  });
  if (gen !== generation || !appRunning) return;
  loopDone = runLoop(config, gen).catch((err) => {
    publish({ error: err.message }, gen);
  });
}

function keptDetail(count) {
  return `${count} scan${count === 1 ? "" : "s"} kept. Place another finger.`;
}

function chooseDetail(count) {
  if (count === 1) return "Choose who this scan belongs to.";
  return `Choose who these ${count} scans belong to.`;
}

function enrollView() {
  if (!collecting || batch.length < 1) return null;
  return { count: batch.length };
}

async function listTemplateNames(config) {
  try {
    return await readdir(path.join(config.fingerprintDir, "templates"));
  } catch {
    return [];
  }
}

/** Write each body to the next free template name. Older prints for this student stay. */
async function writeBatch(config, student, bodies, photos) {
  const primary = enrollmentTemplateFile(student);
  const files = planBatchFiles(primary, await listTemplateNames(config), bodies.length);
  for (let i = 0; i < files.length; i += 1) {
    const photo = fingerprintPhotoPath(config.fingerprintDir, files[i]);
    await rm(photo, { force: true });
    await writeFile(templatePath(config.fingerprintDir, files[i]), bodies[i]);
    if (photos[i]) {
      try {
        await mkdir(path.dirname(photo), { recursive: true });
        await copyFile(photos[i], photo);
      } catch {
        console.error("Could not save an enrolled fingerprint photo.");
      }
    }
  }
  const draft = {
    studentId: student.studentId || "",
    studentName: student.studentName || "",
    rowNumber: student.rowNumber,
    templateFile: primary,
    capturedAt: new Date().toISOString(),
  };
  const index = await loadIndex(config.fingerprintDir);
  const saved = putStudent(index, draft);
  index.pending = null;
  await saveIndex(config.fingerprintDir, index);
  await writeLog(config.fingerprintDir, index);
  return { draft: { ...draft, ashbalStudentId: saved.ashbalStudentId } };
}

async function addMoreScans() {
  if (!currentConfig) throw new Error("The app is still starting.");
  const config = currentConfig;
  if (!collecting) {
    let body;
    try {
      body = await readFile(pendingPath(config.fingerprintDir));
    } catch {
      throw new Error("No fingerprint is waiting.");
    }
    if (!body.length) throw new Error("The saved print is empty.");
    // ponytail: batch stays in memory for this session; a restart drops unassigned scans
    batch = [body];
    batchOrigin = pending;
    collecting = true;
    clearBatchImages();
    await rememberBatchImage(allowedImage);
  }
  if (!batch.length) throw new Error("No fingerprint is waiting.");
  const index = await loadIndex(config.fingerprintDir);
  index.pending = null;
  await saveIndex(config.fingerprintDir, index);
  await rm(pendingPath(config.fingerprintDir), { force: true });
  pending = null;
  publish({
    phase: "ready",
    headline: "Place a finger",
    detail: keptDetail(batch.length),
    error: "",
    enroll: enrollView(),
    ...publishedImages(state.scanImage),
  });
}

async function rescanCapture() {
  if (!currentConfig) throw new Error("The app is still starting.");
  const config = currentConfig;
  pending = null;
  const index = await loadIndex(config.fingerprintDir);
  index.pending = null;
  await saveIndex(config.fingerprintDir, index);
  await rm(pendingPath(config.fingerprintDir), { force: true });
  allowedImage = "";
  if (collecting) {
    batch.pop();
    batchImages.pop();
    batchTokens.pop();
  }
  if (!batch.length) collecting = false;
  publish({
    phase: "ready",
    headline: "Place a finger",
    detail: collecting ? keptDetail(batch.length) : "Listening",
    scanFeedback: null,
    ...publishedImages(""),
    error: "",
    enroll: enrollView(),
  });
}

async function discardScans() {
  if (!currentConfig) throw new Error("The app is still starting.");
  const config = currentConfig;
  pending = null;
  batch = [];
  collecting = false;
  allowedImage = "";
  clearBatchImages();
  const index = await loadIndex(config.fingerprintDir);
  index.pending = null;
  await saveIndex(config.fingerprintDir, index);
  await rm(pendingPath(config.fingerprintDir), { force: true });
  publish({
    phase: "ready",
    headline: "Place a finger",
    detail: "Listening",
    scanFeedback: null,
    error: "",
    enroll: null,
    scanImage: "",
    scanImages: [],
    canCloseSettings: true,
  });
}

async function finishEnroll() {
  if (!collecting || batch.length < 1) {
    collecting = false;
    batch = [];
    clearBatchImages();
    pending = null;
    publish({
      phase: "ready",
      headline: "Place a finger",
      detail: "Listening",
      enroll: null,
      error: "",
      scanImage: "",
      scanImages: [],
    });
    return;
  }
  pending = { batch: true };
  publish({
    phase: "pending",
    headline: "New fingerprint",
    detail: chooseDetail(batch.length),
    error: "",
    enroll: enrollView(),
    canCloseSettings: true,
  });
}

async function assignStudent(student) {
  if (!currentConfig) throw new Error("The app is still starting.");
  if (!accountOwner) throw new Error("Sign in with Ashbal to enroll fingerprints.");
  if (!student) throw new Error("Choose a student from the list.");
  const config = currentConfig;
  const batchSave = collecting && batch.length > 0;
  if (!batchSave && !pending) throw new Error("No fingerprint is waiting.");
  let savedBodies = [];
  if (batchSave) {
    savedBodies = batch.slice();
  } else {
    const uploadBody = await readFile(pendingPath(config.fingerprintDir));
    if (!uploadBody.length) throw new Error("The saved print is empty.");
    savedBodies = [uploadBody];
  }
  const savedCount = savedBodies.length;
  const capture = batchSave ? batchOrigin : pending;

  publish({
    phase: "linking",
    detail: savedCount > 1 ? "Saving these scans…" : "Saving this print…",
    error: "",
    enroll: null,
  });
  const saved = await writeBatch(config, student, savedBodies, batchSave ? batchImages : [allowedImage]);
  requestPrintBackup();
  const draft = saved.draft;
  if (batchSave) {
    batch = [];
    collecting = false;
  }
  const index = await loadIndex(config.fingerprintDir);
  index.pending = null;
  await saveIndex(config.fingerprintDir, index);
  await rm(pendingPath(config.fingerprintDir), { force: true });
  pending = null;
  const cacheKey = student.rowNumber ? String(student.rowNumber) : studentKey(draft);
  cached[cacheKey] = { ...cached[cacheKey], ...draft };

  const linked = {
    phase: "ready",
    headline: "Place a finger",
  };
  const sameAttendance = (!capture?.owner || capture.owner === accountOwner) && capture?.courseId === ashbalAccount?.courseId;
  const plan = sameAttendance ? await acceptPresent(draft).catch((error) => ({ error: error.message })) : null;
  const extra = (plan && markDetail(plan)) || "Saved on this computer.";
  const name = studentDisplayName(draft);
  const detail = batchSave || !name
    ? `Saved ${savedCount} scan${savedCount === 1 ? "" : "s"}. ${extra}`
    : `Linked ${name}. ${extra}`;
  const hadGallery = batchImages.length > 1;
  clearBatchImages();
  publishStudentMatch(draft, draft.capturedAt, {
    ...linked,
    scanFeedback: "saved",
    detail,
    error: "",
    enroll: null,
    scanImages: [],
    present,
    ...(hadGallery ? { scanImage: scanImageUrl() } : {}),
  });
  console.log(`linked fingerprint scans=${savedCount}`);
}

function watchWindow(win) {
  win.webContents.on("console-message", (event, level, message) => {
    const rank = event && (typeof event.level === "number" || typeof event.level === "string") ? event.level : level;
    const text = event && typeof event.message === "string" ? event.message : message;
    const bad = rank === 2 || rank === 3 || rank === "warning" || rank === "error";
    if (bad && text) console.error(`renderer ${text}`);
  });
  win.webContents.on("did-fail-load", (_event, code, description, url) => {
    console.error(`window failed to load ${code} ${description} ${url}`);
  });
  win.webContents.on("render-process-gone", (_event, details) => {
    console.error(`renderer gone ${details?.reason || "unknown"}`);
  });
}

async function createWindow() {
  win = new BrowserWindow({
    width: 1120,
    height: 800,
    minWidth: 900,
    minHeight: 680,
    show: false,
    backgroundColor: "#f5f6f7",
    autoHideMenuBar: true,
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: "#f5f6f7",
      symbolColor: "#221e19",
      height: 48,
    },
    title: "Masjid Attendance",
    // Packaged builds leave this unset so Windows uses the icon in the exe.
    // ../../build/icon.png exists only in the dev tree, not inside app.asar.
    icon: app.isPackaged ? undefined : path.join(mainDir, "../../build/icon.png"),
    webPreferences: {
      preload: path.join(mainDir, "../preload/index.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenu(null);
  watchWindow(win);
  const devServer = !app.isPackaged && process.env.ELECTRON_RENDERER_URL;
  if (devServer) {
    win.webContents.on("before-input-event", (event, input) => {
      if (input.type === "keyDown" && input.key === "F12") {
        win.webContents.toggleDevTools();
        event.preventDefault();
      }
    });
  }
  win.once("ready-to-show", () => {
    win.show();
    console.log("attendance window open");
  });
  if (devServer) {
    await win.loadFile(path.join(app.getAppPath(), "scripts/dev-renderer.html"), { query: { server: devServer } });
  } else {
    await win.loadFile(path.join(mainDir, "../renderer/index.html"));
  }
  win.webContents.send("state", state);
}

async function printRoster(config) {
  const [index, names] = await Promise.all([loadIndex(config.fingerprintDir), listTemplateNames(config)]);
  return { students: studentsWithPrints(index.students, names) };
}

function clearPrintInventory() {
  printInventory = undefined;
  galleryPhotos.clear();
}

async function loadPrintInventory(config) {
  const [roster, photos] = await Promise.all([
    printRoster(config),
    readdir(path.join(config.fingerprintDir, "photos"), { withFileTypes: true }).catch(() => []),
  ]);
  const names = new Set(photos.filter(file => file.isFile()).map(file => file.name));
  const gallery = new Map();
  const searches = new Map();
  const view = new Map(roster.students.map(student => {
    const photos = student.localFiles.flatMap(template => {
      const file = fingerprintPhotoPath(config.fingerprintDir, template);
      if (!names.has(path.basename(file))) return [];
      const token = createHmac("sha256", galleryKey).update(file).digest("hex");
      const slot = `/${token}.jpg`;
      gallery.set(slot, { config, file });
      return [`print://gallery${slot}`];
    });
    return [student.key, {
      key: student.key,
      studentName: studentDisplayName(student),
      count: student.count,
      canLink: !!student.studentId && !canonicalAshbalStudentId(student.studentId),
      linked: Boolean(student.ashbalStudentId),
      photos,
    }];
  }));
  return {
    gallery,
    search(query, language) {
      const locale = language === "ar" ? "ar" : "en";
      if (!searches.has(locale)) searches.set(locale, createFingerprintSearch(roster.students, locale));
      return searches.get(locale)(query).map(({ key }) => view.get(key));
    },
  };
}

async function linkPrintToAshbal(key, studentId, context) {
  const id = canonicalAshbalStudentId(studentId);
  if (state.phase !== "prints" || context !== attendanceContext || !id ||
      !currentRoster()?.some(student => student.studentId === id)) {
    return { ok: false, error: "Choose a student from the list." };
  }
  const { fingerprintDir } = currentConfig;
  const index = await loadIndex(fingerprintDir);
  const target = Object.hasOwn(index.students, key) && index.students[key];
  if (!target?.studentId || canonicalAshbalStudentId(target.studentId)) {
    return { ok: false, error: "Choose an older fingerprint link." };
  }
  target.ashbalStudentId = id;
  await saveIndex(fingerprintDir, index);
  clearPrintInventory();
  courseSync?.refresh();
  cached = {};
  return { ok: true };
}

function publishPrintsDeleted() {
  publish({
    phase: "prints",
    headline: "Fingerprints",
    detail: "Prints deleted.",
    error: "",
    canCloseSettings: true,
  });
}

async function forgetLocalPrint(config, student, files) {
  printsEpoch += 1;
  const id = canonicalPrintStudentId(student.studentId);
  for (const file of files) {
    await rm(fingerprintPhotoPath(config.fingerprintDir, file), { force: true });
    await rm(templatePath(config.fingerprintDir, file), { force: true });
  }
  const index = await loadIndex(config.fingerprintDir);
  await saveIndex(config.fingerprintDir, dropPrintEnrollment(index, student, files));
  for (const cachedStudent of Object.values(cached)) {
    const sameId = id && canonicalPrintStudentId(cachedStudent.studentId) === id;
    const sameName =
      !id &&
      !String(student.key || "").startsWith("file:") &&
      !canonicalPrintStudentId(cachedStudent.studentId) &&
      student.studentName &&
      String(cachedStudent.studentName || "").trim().toLowerCase() === student.studentName.trim().toLowerCase();
    const pointed = files.some((file) => file.toLowerCase() === String(cachedStudent.templateFile || "").toLowerCase());
    if (sameId || sameName || pointed) {
      cachedStudent.templateFile = "";
      cachedStudent.capturedAt = "";
    }
  }
}

async function deleteStudentPrints(key) {
  if (!currentConfig?.fingerprintDir) throw new Error("The app is still starting.");
  const config = currentConfig;
  const student = (await printRoster(config)).students.find((item) => item.key === String(key || ""));
  if (!student) throw new Error("Choose a student from the list.");
  const plan = planStudentPrintDelete(student, [], await listTemplateNames(config));
  await forgetLocalPrint(config, student, plan.localFiles);
  publishPrintsDeleted();
}

async function finishLocalPrintWipe(config) {
  clearProfileLookup();
  printsEpoch += 1;
  pending = null;
  batch = [];
  collecting = false;
  clearBatchImages();
  allowedImage = "";
  const removed = await clearFingerprints(config.fingerprintDir, { keepStudents: true });
  cached = {};
  console.log(`cleared fingerprints removed=${removed}`);
  publish({
    phase: "config",
    detail: "All fingerprints deleted.",
    error: "",
    lastMatch: null,
    enroll: null,
    scanImage: "",
    scanImages: [],
    canCloseSettings: true,
  });
}

function rememberScreen() {
  if (state.phase === "config" || state.phase === "prints" || state.phase === "linking") return;
  savedScreen = { phase: state.phase, headline: state.headline, detail: state.detail };
}

const environmentBusy = "An environment change is already in progress.";

async function changeLocalEnvironment(environment) {
  if (environment !== "prod" && environment !== "dev") {
    return { ok: false, error: "Choose Production or Local dev." };
  }
  if (state.phase !== "config" || !currentConfig) {
    return { ok: false, error: "Open Settings to change environments." };
  }
  if (signInAttempt) return { ok: false, error: "Finish Ashbal sign-in first." };
  if (environment === localEnvironment) return { ok: true };

  switchingEnvironment = true;
  try {
    activeScan?.controller.abort();
    await Promise.allSettled([...activeRequests, activeScan?.done]);
    await lock;
    if (pending || collecting) return { ok: false, error: "Finish or discard the current enrollment before changing environments." };

    const config = environmentConfig(loadConfig(configOptions()), environment);
    const stores = environmentStores(environment);
    const identity = await stores.accountStore.read();
    await writeLog(config.fingerprintDir, await loadIndex(config.fingerprintDir));
    if (quitRequested) return { ok: false };
    await writeConfigFile(config, { localEnvironment: environment });

    const gen = advanceScannerGeneration();
    await loopDone;
    stopCourseSync();
    localEnvironment = environment;
    ({ accountStore, attendanceStore } = stores);
    currentConfig = config;
    savedScreen = null;
    allowedImage = "";
    clearBatchImages();
    scanFailStreak = 0;
    await setAccount(identity);
    startCourseSync();
    publishAccount();
    pause = false;
    await resumeScanner(config, gen, { localEnvironment, restorePendingScan: true, trace: [], scanImage: "" });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message };
  } finally {
    switchingEnvironment = false;
    requestPrintBackup();
  }
}

function readNewStudent(input) {
  const field = (value) => typeof value === "string" ? value.trim() : "";
  const firstName = field(input?.firstName);
  const lastName = field(input?.lastName);
  if (!firstName || !lastName || `${firstName} ${lastName}`.length > 200) {
    throw new Error("Enter a first and last name totaling at most 200 characters.");
  }
  const fatherName = field(input.fatherName);
  const whatsapp = field(input.whatsapp);
  const location = field(input.location);
  const teacherId = canonicalAshbalStudentId(input.teacherId);
  if (fatherName.length > 200 || whatsapp.length > 40 || location.length > 200 ||
      typeof input.active !== "boolean" || (input.teacherId && !teacherId)) {
    throw new Error("Check the student details and try again.");
  }
  const year = field(input.birthYear)
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 15));
  const birthYear = year ? Number(year) : null;
  if (year && (!/^\d{4}$/.test(year) || birthYear < 1900 || birthYear > new Date().getFullYear())) {
    throw new Error("Enter a birth year between 1900 and the current year.");
  }
  return {
    firstName, lastName, fatherName: fatherName || null, birthYear, whatsapp: whatsapp || null,
    location: location || null, teacherId: teacherId || null, active: input.active,
  };
}

function withStudentApproval(message, action) {
  return exclusive(async () => {
    if (state.phase !== "pending" || !pending || !currentConfig) return { ok: false, error: "No fingerprint is waiting." };
    if (!ashbalAccount) return { ok: false, error: "Sign in with Ashbal to enroll fingerprints." };
    const detail = state.detail;
    const attempt = new AbortController();
    studentCreationAttempt = attempt;
    publish({ phase: "linking", creatingStudent: true, detail: message, error: "" });
    try {
      return await action({
        account: ashbalAccount,
        issuer: ashbalIssuer(),
        openBrowser: (url) => shell.openExternal(url),
        fetch: (url, options) => net.fetch(url, options),
        signal: attempt.signal,
      });
    } catch (error) {
      publish({ error: error.message });
      return { ok: false, error: error.message };
    } finally {
      studentCreationAttempt = null;
      publish({
        creatingStudent: false,
        ...(pending && state.phase === "linking" ? { phase: "pending", detail } : {}),
      });
    }
  });
}

function registerIpc() {
  ipcMain.handle("setLocalEnvironment", (_event, environment) => {
    if (switchingEnvironment || quitRequested) return { ok: false, error: environmentBusy };
    environmentRequest = changeLocalEnvironment(environment);
    return environmentRequest;
  });
  ipcMain.handle("getState", () => state);
  ipcMain.handle("getLocalAshbalStatus", async () => {
    if (localEnvironment !== "dev") return null;
    const url = new URL("/health", LOCAL_ASHBAL_ISSUER);
    let online = false;
    try {
      const response = await net.fetch(url.href, {
        cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(2500),
      });
      online = response.ok && (await response.json()).ok === true;
    } catch {
      // Local attendance is still available when Ashbal is offline.
    }
    return { online, address: url.host };
  });
  function handle(channel, handler) {
    ipcMain.handle(channel, (...args) => {
      // Restart is idempotent and before-quit already waits for any environment change.
      const restart = channel === "installUpdate" && updateState.status === "downloaded";
      if (!restart && (switchingEnvironment || quitRequested)) return { ok: false, error: environmentBusy };
      const request = Promise.resolve().then(() => handler(...args));
      activeRequests.add(request);
      return request.finally(() => activeRequests.delete(request));
    });
  }
  handle("retryAshbalSync", (_event, context) => {
    if (context !== attendanceContext || switchingEnvironment || !courseSync || !hasAshbalSync()) {
      return { ok: false, error: "The attendance context changed. Try again." };
    }
    courseSync.refresh();
    return { ok: true };
  });
  handle("signInAshbal", async () => {
    const recover = state.phase === "ready" && ashbalAccount?.courseId && present.length > 0;
    if (signInAttempt || hasAshbalSync() || (!recover && state.phase !== "config")) return;
    const attempt = new AbortController();
    signInAttempt = attempt;
    publishAccount();
    const previousOwner = accountOwner;
    let message = "";
    try {
      const identity = await signInWithAshbal({
        issuer: ashbalIssuer(),
        openBrowser: (url) => shell.openExternal(url),
        fetch: (url, options) => net.fetch(url, options),
        signal: attempt.signal,
      });
      await exclusive(async () => {
        attempt.signal.throwIfAborted();
        if (accountOwner !== previousOwner || (ashbalAccount && identity.sub !== ashbalAccount.sub)) {
          throw new Error("Choose the same Ashbal account you use in this app.");
        }
        const selected = ashbalAccount?.courseId;
        const courseId = selectedCourse(identity.courses, selected);
        const account = courseId ? { ...identity, courseId } : identity;
        try { await accountStore.save(account, attempt.signal); }
        catch { throw new Error("Could not save the Ashbal account on this device."); }
        stopCourseSync();
        await setAccount(account);
        startCourseSync();
      });
    } catch (error) {
      if (!attempt.signal.aborted) message = error.message;
    } finally {
      signInAttempt = null;
      publishAccount(message);
    }
  });
  handle("openAshbalStudent", (_event, id, context) => openAshbalPage("student", id, context));
  handle("openAshbalCourse", (_event, id, context) => openAshbalPage("attendance", id, context));
  handle("openAshbalReports", (_event, id, context) => openAshbalPage("reports", id, context));
  handle("loadAshbalDashboard", (_event, id, context) => loadAshbalDashboard(id, context));
  handle("selectAshbalCourse", async (_event, courseId) => {
    if (typeof courseId !== "string") return { ok: false, error: "Choose an Ashbal course." };
    try {
      return await exclusive(async () => {
        if (!ashbalAccount || state.phase !== "ready" || pending || collecting) {
          return { ok: false, error: "Finish the current scan before changing courses." };
        }
        if (!ashbalAccount.courses?.some(({ id }) => id === courseId)) {
          return { ok: false, error: "Choose an Ashbal course." };
        }
        const account = { ...ashbalAccount, courseId };
        await accountStore.save(account);
        await setAccount(account);
        courseSync?.refresh();
        publishAccount();
        return { ok: true };
      });
    } catch {
      return { ok: false, error: "Could not save the selected course." };
    }
  });
  handle("cancelAshbalSignIn", () => signInAttempt?.abort());
  handle("signOutAshbal", () => exclusive(async () => {
    if (signInAttempt || state.phase !== "config") return;
    try {
      await accountStore.clear();
      void courseSync?.signOut();
      courseSync = undefined;
      await setAccount(null);
      publishAccount();
    } catch {
      publishAccount("Could not sign out of Ashbal on this device.");
    }
  }));
  handle("checkForUpdates", () => checkForUpdates());
  handle("installUpdate", installUpdate);
  async function loadSearchRoster(enrollment) {
    const config = currentConfig;
    const owner = accountOwner;
    if (!config || !owner) return { students: [], error: "Sign in with Ashbal to look up students." };
    const context = attendanceContext;
    const [choices, names, records] = await Promise.all([
      localStudents(config).catch(() => null),
      enrollment ? listTemplateNames(config) : [],
      attendanceStore.read().catch(() => []),
    ]);
    if (!choices) return { students: [], error: "Could not read the local student list." };
    if (context !== attendanceContext || config !== currentConfig) return { students: [] };
    const snapshot = currentRoster();
    const prior = attendancePriors(snapshot ? records.map(record => ({
      ...record, studentId: record.ashbalCheckIn?.studentId || record.studentId,
    })) : records, owner, ashbalAccount?.courseId);
    const templates = indexStudentTemplates(names);
    const rows = searchRoster(snapshot, choices, student => templates.filesFor(student).length, prior);
    if (enrollment) {
      for (const { choice, target } of rows) if (!choice.ambiguous) cached[choice.key] = target;
    }
    return { students: rows.map(row => row.choice), courseRoster: Boolean(snapshot), scope: `${owner}:${ashbalAccount.courseId}` };
  }
  handle("studentRoster", () => loadSearchRoster(false));
  handle("enrollmentRoster", () => loadSearchRoster(true));
  handle("loadEnrollmentTeachers", () => withStudentApproval("Approve teacher lookup in your browser.", async (options) => ({
    ok: true,
    teachers: await listAshbalEnrollmentTeachers(options),
  })));
  handle("enrollNewStudent", (_event, input) => withStudentApproval("Approve student creation in your browser.", async (options) => {
    const profile = readNewStudent(input);
    const draft = pending.ashbalStudent;
    const retryId = draft?.owner === accountOwner ? canonicalAshbalStudentId(draft.id) : "";
    const studentId = retryId || randomUUID();
    // Keep the same UUID after an ambiguous response, without persisting the student's profile.
    const ashbalStudent = { owner: accountOwner, id: studentId };
    if (!pending.batch) {
      const index = await loadIndex(currentConfig.fingerprintDir);
      await access(pendingPath(currentConfig.fingerprintDir));
      index.pending = { ...pending, ashbalStudent };
      await saveIndex(currentConfig.fingerprintDir, index);
    }
    pending.ashbalStudent = ashbalStudent;
    const student = await createStudentWithAshbal({ ...options, student: { studentId, ...profile } });
    await assignStudent(student);
    return { ok: true };
  }));
  handle("cancelStudentCreation", () => { studentCreationAttempt?.abort(); });
  handle("assign", async (_event, key) => {
    try {
      if (typeof key !== "string") throw new Error("Choose a student from the list.");
      await exclusive(() => assignStudent(Object.hasOwn(cached, key) ? cached[key] : null));
      return { ok: true };
    } catch (err) {
      publish({
        phase: pending ? "pending" : state.phase,
        detail: err.message,
        error: err.message,
      });
      return { ok: false, error: err.message };
    }
  });
  handle("rescan", async () => {
    try {
      await exclusive(() => rescanCapture());
      return { ok: true };
    } catch (err) {
      publish({ error: err.message });
      return { ok: false, error: err.message };
    }
  });
  handle("discardScans", async () => {
    try {
      await exclusive(() => discardScans());
      return { ok: true };
    } catch (err) {
      publish({ error: err.message });
      return { ok: false, error: err.message };
    }
  });
  handle("addMoreScans", async () => {
    try {
      await exclusive(() => addMoreScans());
      return { ok: true };
    } catch (err) {
      publish({
        phase: pending ? "pending" : state.phase,
        detail: err.message,
        error: err.message,
      });
      return { ok: false, error: err.message };
    }
  });
  handle("finishEnroll", async () => {
    await exclusive(() => finishEnroll());
    return { ok: true };
  });
  handle("openSettings", () => {
    if (state.phase === "linking") return;
    rememberScreen();
    pause = true;
    publish({
      phase: "config",
      headline: "Setup",
      detail: "Ashbal account and scanner.",
      error: "",
      canCloseSettings: true,
    });
  });
  handle("closeSettings", () => {
    signInAttempt?.abort();
    if (!currentConfig) return;
    pause = false;
    if (pending) {
      publish({
        phase: "pending",
        headline: "New fingerprint",
        detail: collecting ? chooseDetail(batch.length) : "Choose who this print belongs to.",
        error: "",
        enroll: enrollView(),
      });
      return;
    }
    const next = savedScreen || { phase: "ready", headline: "Place a finger", detail: "Listening" };
    publish({
      phase: next.phase === "config" || next.phase === "prints" || next.phase === "linking" ? "ready" : next.phase,
      headline: next.headline || "Place a finger",
      detail: next.detail || "Listening",
      error: "",
    });
  });
  handle("openPrints", () => {
    signInAttempt?.abort();
    if (state.phase === "linking") return;
    rememberScreen();
    pause = true;
    publish({
      phase: "prints",
      headline: "Fingerprints",
      detail: "Browse the fingerprints saved on this computer.",
      error: "",
      canCloseSettings: true,
    });
  });
  handle("closePrints", () => {
    if (!currentConfig) return;
    pause = false;
    if (pending) {
      publish({
        phase: "pending",
        headline: "New fingerprint",
        detail: collecting ? chooseDetail(batch.length) : "Choose who this print belongs to.",
        error: "",
        enroll: enrollView(),
      });
      return;
    }
    const next = savedScreen || { phase: "ready", headline: "Place a finger", detail: "Listening" };
    publish({
      phase: next.phase === "config" || next.phase === "prints" || next.phase === "linking" ? "ready" : next.phase,
      headline: next.headline || "Place a finger",
      detail: next.detail || "Listening",
      error: "",
    });
  });
  handle("listPrints", async (_event, query, language) => {
    const config = currentConfig;
    if (!config?.fingerprintDir || state.phase !== "prints") return [];
    printInventory ??= loadPrintInventory(config);
    const request = printInventory;
    try {
      const inventory = await request;
      if (request !== printInventory || config !== currentConfig || state.phase !== "prints") return [];
      galleryPhotos = inventory.gallery;
      return inventory.search(query, language);
    } catch (err) {
      if (request === printInventory) clearPrintInventory();
      console.error(err.message);
      return [];
    }
  });
  handle("linkPrintToAshbal", (_event, key, studentId, context) => exclusive(() => linkPrintToAshbal(key, studentId, context)));
  handle("deleteStudentPrints", async (_event, key) => {
    try {
      await exclusive(() => deleteStudentPrints(key));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    } finally {
      clearPrintInventory();
    }
  });
  handle("saveConfig", async (_event, input) => {
    try {
      signInAttempt?.abort();
      const prev = loadConfig(configOptions());
      const scannerPath = String(input?.zk4500Cli || "").trim();
      await writeConfigFile(prev, {
        ...(scannerPath && scannerPath !== prev.zk4500Cli ? { zk4500Cli: scannerPath } : {}),
        scanTimeoutSeconds: prev.scanTimeoutSeconds,
        syncIntervalSeconds: prev.syncIntervalSeconds,
      });
      pause = false;
      await startLoop();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
  handle("markPresent", async (_event, id, context) => {
    try {
      return await exclusive(async () => {
        if (context !== undefined && context !== attendanceContext) throw new Error("The attendance context changed. Try again.");
        if (!currentConfig) throw new Error("The app is still starting.");
        const roster = currentRoster() ?? await localStudents(currentConfig);
        const student = roster.find((entry) => entry.studentId === id);
        if (!student) throw new Error("Choose a student from the list.");
        const at = new Date().toISOString();
        await acceptPresent(student, at);
        publishStudentMatch(student, at);
        return { ok: true };
      });
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });
  handle("undoAttendance", async (_event, input) => {
    try { return await exclusive(() => acceptAbsent(input)); }
    catch (error) { return { ok: false, error: error.message }; }
  });
  handle("clearFingerprints", async () => {
    if (!currentConfig?.fingerprintDir) return { ok: false, error: "The app is still starting." };
    try {
      await exclusive(() => finishLocalPrintWipe(currentConfig));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });
  handle("pickFile", async (_event, kind) => {
    const filters =
      kind === "exe"
        ? [{ name: "Executable", extensions: ["exe"] }]
        : [{ name: "JSON", extensions: ["json"] }];
    const result = await dialog.showOpenDialog(win, { properties: ["openFile"], filters });
    if (result.canceled || !result.filePaths[0]) return "";
    return result.filePaths[0];
  });
}

app.setPath("userData", legacyUserDataPath(app.getPath("appData")));

if (!app.requestSingleInstanceLock()) {
  if (!app.isPackaged) console.error("Close the open Masjid Attendance window, then run bun dev again.");
  app.quit();
} else {
  let switchingToInstalled = false;
  app.on("second-instance", (_event, argv) => {
    const installed = path.join(process.env.LOCALAPPDATA || "", "Programs", "attendance-app", "Masjid Attendance.exe");
    if (!app.isPackaged && argv[0] && path.relative(installed, argv[0]) === "") {
      if (switchingToInstalled || quitRequested) return;
      switchingToInstalled = true;
      // Older installers also honor this variable. Launch them with their own renderer.
      delete process.env.ELECTRON_RENDERER_URL;
      app.relaunch({ execPath: installed, args: [] });
      app.quit();
      return;
    }
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  app.whenReady().then(async () => {
    try {
      protocol.handle("print", async (request) => {
        const file = printFile(request.url);
        if (!file) return new Response("Not found", { status: 404 });
        try {
          const response = await net.fetch(pathToFileURL(file).href);
          return new Response(response.body, {
            status: response.status,
            headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" },
          });
        } catch {
          return new Response("Not found", { status: 404 });
        }
      });
      app.setAppUserModelId("com.masjid.attendance");
      Menu.setApplicationMenu(null);
      registerIpc();
      updateState.version = app.getVersion();
      state.appVersion = app.getVersion();
      setupAutoUpdater();
      try {
        localEnvironment = loadConfig(configOptions()).localEnvironment;
        ({ accountStore, attendanceStore } = environmentStores(localEnvironment));
        state.localEnvironment = localEnvironment;
        await setAccount(await accountStore.read());
        startCourseSync();
        publishAccount();
      } catch {
        publishAccount("The saved Ashbal account could not be opened.");
      }
      // The renderer can open Settings as soon as it loads. Finish restoring
      // the scanner screen first so startup cannot navigate away from it.
      try {
        await startLoop();
      } finally {
        if (appRunning) await createWindow();
        courseSync?.refresh();
        win?.on("focus", () => courseSync?.refresh());
      }
      if (app.isPackaged) {
        const checkInBackground = () => void checkForUpdates({ background: true });
        setTimeout(checkInBackground, 1000).unref();
        setInterval(checkInBackground, UPDATE_CHECK_INTERVAL_MS).unref();
        win?.on("focus", checkInBackground);
        powerMonitor.on("resume", checkInBackground);
      }
      setInterval(() => {
        if (switchingEnvironment || quitRequested) return;
        void syncPrintBackup();
        void exclusive(publishAttendance).catch(() => publish({ error: "Could not read local attendance." }));
      }, (currentConfig?.syncIntervalSeconds || 60) * 1000).unref();
    } catch (err) {
      console.error(err);
      publish({
        phase: "ready",
        headline: "Place a finger",
        detail: err.message,
        error: err.message,
        canCloseSettings: true,
      });
    }
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", (event) => {
    if (quitRequested) return;
    event.preventDefault();
    quitRequested = true;
    appRunning = false;
    advanceScannerGeneration();
    signInAttempt?.abort();
    studentCreationAttempt?.abort();
    clearProfileLookup();
    stopCourseSync();
    Promise.allSettled([loopDone, lock, ...activeRequests, environmentRequest]).then(async () => {
      await stopScannerWorker();
    }).catch((error) => console.error(error.message)).finally(() => {
      if (installUpdateOnQuit) autoUpdater.quitAndInstall(true, true);
      else app.quit();
    });
  });
}
