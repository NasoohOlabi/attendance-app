import { randomBytes } from "node:crypto";
import { io } from "socket.io-client";
import { ASHBAL_CLIENT_ID, ASHBAL_ISSUER, readAshbalCourses } from "./ashbal-oauth.mjs";
import { canonicalAshbalStudentId } from "./store.mjs";
import { createWorkspaceRefresh, startWorkspaceRepair } from "./.generated/workspaceSync.mjs";

const TOKEN_MARGIN_MS = 15_000;

export function syncAshbalCourses({ issuer = ASHBAL_ISSUER, refreshToken, retryKey, fetch, saveRefreshToken, updateCourses, endAccess, syncCheckIns, refreshRoster, refreshDashboard, connect = io }) {
  const stopped = new AbortController();
  let accessToken;
  let pendingGrant;
  let grantRequest;
  let denial;
  let expiresAt = 0;
  let socket;
  const courses = createWorkspaceRefresh(read);
  const dashboard = createWorkspaceRefresh(() => refreshDashboard?.());
  const roster = createWorkspaceRefresh(() => refreshRoster?.(readCourseResource, stopped.signal));
  const repair = startWorkspaceRepair(() => socket?.connected, refresh);

  function stop() {
    stopped.abort();
    courses.stop();
    dashboard.stop();
    roster.stop();
    repair.stop();
    socket?.removeAllListeners().disconnect();
    accessToken = pendingGrant = refreshToken = retryKey = undefined;
  }

  async function signOut() {
    const token = pendingGrant?.refresh_token ?? refreshToken;
    stop();
    if (!token) return;
    // Local sign-out must also work offline.
    await fetch(`${issuer}/oauth2/revoke`, {
      method: "POST", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(3000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: ASHBAL_CLIENT_ID, token_type_hint: "refresh_token", token }),
    }).catch(() => {});
  }

  function denyAccess() {
    denial ??= Promise.resolve().then(() => endAccess(stopped.signal)).finally(stop);
    return denial;
  }

  function requestOptions(signal = stopped.signal) {
    return {
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.any([stopped.signal, signal, AbortSignal.timeout(20_000)]),
    };
  }

  async function renewGrant() {
    if (!pendingGrant) {
      const exchange = await fetch(`${issuer}/oauth2/token`, {
        ...requestOptions(),
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: ASHBAL_CLIENT_ID,
          refresh_token: refreshToken,
          ...(retryKey && { desktop_retry: retryKey }),
          resource: `${issuer}/oauth2/userinfo`,
        }),
      });
      // Only a definitive OAuth denial invalidates the encrypted grant.
      if (!exchange.ok) {
        if (exchange.status === 400 && (await exchange.json().catch(() => null))?.error === "invalid_grant") {
          await denyAccess();
        }
        return;
      }
      const grant = await exchange.json();
      if (typeof grant.refresh_token !== "string" || !grant.refresh_token ||
          typeof grant.access_token !== "string" || !grant.access_token ||
          !Number.isFinite(grant.expires_in) || grant.expires_in <= 0) return;
      stopped.signal.throwIfAborted();
      pendingGrant = { ...grant, expiresAt: Date.now() + grant.expires_in * 1000 };
    }
    // A rotating grant must be stored before the next request can reuse it.
    const nextKey = randomBytes(32).toString("base64url");
    await saveRefreshToken(pendingGrant.refresh_token, stopped.signal, nextKey);
    stopped.signal.throwIfAborted();
    refreshToken = pendingGrant.refresh_token;
    retryKey = nextKey;
    accessToken = pendingGrant.access_token;
    expiresAt = pendingGrant.expiresAt;
    pendingGrant = undefined;
    socket?.removeAllListeners().disconnect();
    socket = undefined;
    return accessToken;
  }

  async function getAccessToken() {
    if (stopped.signal.aborted) return;
    if (Date.now() + TOKEN_MARGIN_MS < expiresAt) return accessToken;
    // Profile and course requests share one rotation of the encrypted grant.
    grantRequest ??= renewGrant().finally(() => { grantRequest = undefined; });
    return grantRequest;
  }

  async function authorizedFetch(url, options, signal = stopped.signal) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await getAccessToken();
      if (!token || stopped.signal.aborted || signal.aborted) return;
      const response = await fetch(url, {
        ...requestOptions(signal), ...options,
        headers: { ...options.headers, Authorization: `Bearer ${token}` },
      });
      if (response.status !== 401) return response;
      // A late rejection must not expire a newer bearer from another request.
      if (token === accessToken) expiresAt = 0;
    }
  }

  async function read() {
    if (!await getAccessToken()) return;
    await syncCheckIns?.(sendCheckIn, stopped.signal, resolveStudent)?.catch(() => undefined);
    if (stopped.signal.aborted) return;
    const response = await authorizedFetch(`${issuer}/oauth2/attendance-courses`, {});
    if (!response?.ok || stopped.signal.aborted) return;
    await updateCourses(readAshbalCourses((await response.json()).courses), stopped.signal);
    if (stopped.signal.aborted) return;
    if (!socket) {
      socket = connect(new URL(issuer).origin, {
        autoConnect: false,
        forceNew: true,
        autoUnref: true,
        transports: ["websocket", "polling"],
        tryAllTransports: true,
        auth: { token: accessToken },
        extraHeaders: { Authorization: `Bearer ${accessToken}` },
      });
      // Another station can change totals without changing the course list or roster.
      const workspaceChanged = () => {
        dashboard.schedule();
        refresh();
      };
      socket.on("workspace:changed", workspaceChanged);
      socket.on("connect", workspaceChanged);
      socket.on("disconnect", (reason) => {
        if (reason === "io server disconnect") refresh();
      });
    }
    if (!socket.active) socket.connect();
  }

  async function postAttendance(resource, body) {
    const response = await authorizedFetch(`${issuer}/oauth2/${resource}`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response) throw new Error("Ashbal is unavailable.");
    return response;
  }

  async function resolveStudent(courseId, name) {
    const response = await postAttendance("attendance-resolve", { courseId, name });
    if (response.status === 400 || response.status === 413) return null;
    if (!response.ok) return;
    const { studentId } = await response.json();
    // null means no safe match. A failed or invalid response needs a retry.
    return studentId === null ? null : canonicalAshbalStudentId(studentId) || undefined;
  }

  async function sendCheckIn(operation) {
    const response = await postAttendance("attendance-checkins", operation);
    if (response.status === 422 && !operation.undoOf) return "ineligible";
    if ([400, 409, 422].includes(response.status)) return "rejected";
    if (!response.ok) return;
    const { status } = await response.json();
    if (status === "synced" || status === "unchanged") return status;
  }

  async function readCourseResource(resource, key, value, signal) {
    if (signal.aborted || stopped.signal.aborted) return;
    const url = new URL(`${issuer}/oauth2/${resource}`);
    url.searchParams.set(key, value);
    const response = await authorizedFetch(url.href, { cache: "no-store" }, signal);
    if (response?.ok) return response.json();
  }

  async function loadStudentProfile(studentId, signal) {
    const profile = await readCourseResource("attendance-profile", "studentId", studentId, signal);
    if (!profile) return;
    const { whatsapp, fatherName, birthYear, group, teacherName } = profile;
    const field = (value) => typeof value === "string" ? value.trim() : "";
    return {
      phone: field(whatsapp),
      fatherName: field(fatherName),
      birthYear: Number.isInteger(birthYear) ? birthYear : null,
      group: field(group),
      teacherName: field(teacherName),
    };
  }

  async function loadCourseDashboard(courseId) {
    const report = await readCourseResource("attendance-dashboard", "courseId", courseId, AbortSignal.timeout(10_000));
    if (!Array.isArray(report?.days) || report.days.length > 14) return;
    let previous = "";
    return report.days.map(({ date, count }) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= previous ||
          !Number.isSafeInteger(count) || count < 0) throw new Error("Ashbal returned invalid attendance totals.");
      previous = date;
      return { label: date.split("-").reverse().join("/"), count };
    });
  }

  function refresh() {
    repair.requested();
    courses.schedule();
    if (refreshRoster) roster.schedule();
  }

  refresh();
  return { refresh, stop, signOut, loadStudentProfile, loadCourseDashboard };
}
