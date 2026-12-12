import { io } from "socket.io-client";
import { ASHBAL_CLIENT_ID, ASHBAL_ISSUER, readAshbalCourses } from "./ashbal-oauth.mjs";
import { canonicalAshbalStudentId } from "./store.mjs";

const REPAIR_MS = 60_000;
const COALESCE_MS = 40;
const TOKEN_MARGIN_MS = 15_000;

export function syncAshbalCourses({ issuer = ASHBAL_ISSUER, refreshToken, fetch, saveRefreshToken, updateCourses, endAccess, syncCheckIns, connect = io }) {
  const stopped = new AbortController();
  let accessToken;
  let pendingGrant;
  let grantRequest;
  let denial;
  let expiresAt = 0;
  let socket;
  let timer;
  let reading = false;
  let trailing = false;

  function stop() {
    stopped.abort();
    clearTimeout(timer);
    clearInterval(repair);
    socket?.removeAllListeners().disconnect();
    accessToken = pendingGrant = refreshToken = undefined;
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
          resource: `${issuer}/oauth2/userinfo`,
        }),
      });
      if (exchange.status === 400 || exchange.status === 401 || exchange.status === 403) {
        await denyAccess();
        return;
      }
      if (!exchange.ok) return;
      const grant = await exchange.json();
      if (typeof grant.refresh_token !== "string" || !grant.refresh_token ||
          typeof grant.access_token !== "string" || !grant.access_token ||
          !Number.isFinite(grant.expires_in) || grant.expires_in <= 0) return;
      stopped.signal.throwIfAborted();
      pendingGrant = { ...grant, expiresAt: Date.now() + grant.expires_in * 1000 };
    }
    // A rotating grant must be stored before the next request can reuse it.
    await saveRefreshToken(pendingGrant.refresh_token, stopped.signal);
    stopped.signal.throwIfAborted();
    refreshToken = pendingGrant.refresh_token;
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

  async function read() {
    if (!await getAccessToken()) return;
    await syncCheckIns?.(sendCheckIn, stopped.signal, resolveStudent)?.catch(() => undefined);
    if (stopped.signal.aborted) return;
    const response = await fetch(`${issuer}/oauth2/attendance-courses`, {
      ...requestOptions(),
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (response.status === 401 || response.status === 403) {
      await denyAccess();
      return;
    }
    if (!response.ok) return;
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
      socket.on("workspace:changed", refresh);
      socket.on("connect", refresh);
      socket.on("disconnect", (reason) => {
        if (reason === "io server disconnect") refresh();
      });
    }
    if (!socket.active) socket.connect();
  }

  async function postAttendance(resource, body) {
    const token = await getAccessToken();
    stopped.signal.throwIfAborted();
    if (!token) throw new Error("Ashbal is unavailable.");
    return fetch(`${issuer}/oauth2/${resource}`, {
      ...requestOptions(),
      method: "POST",
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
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
    if ([400, 409, 422].includes(response.status)) return "problem";
    if (!response.ok) return;
    const { status } = await response.json();
    if (status === "synced" || status === "unchanged") return status;
  }

  async function readCourseResource(resource, key, value, signal) {
    if (signal.aborted || stopped.signal.aborted) return;
    const token = await getAccessToken();
    if (!token || stopped.signal.aborted || signal.aborted) return;
    const url = new URL(`${issuer}/oauth2/${resource}`);
    url.searchParams.set(key, value);
    const response = await fetch(url.href, {
      ...requestOptions(signal),
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 401 || response.status === 403) {
      if (!stopped.signal.aborted && token === accessToken) await denyAccess();
      return;
    }
    if (response.ok) return response.json();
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
    if (stopped.signal.aborted) return;
    if (reading) {
      trailing = true;
      return;
    }
    if (timer) return;
    timer = setTimeout(async () => {
      timer = undefined;
      reading = true;
      try {
        await read();
      } catch {
        // Keep the last authorized course list during a connection failure.
      } finally {
        reading = false;
        if (trailing) {
          trailing = false;
          refresh();
        }
      }
    }, COALESCE_MS);
    timer.unref();
  }

  const repair = setInterval(refresh, REPAIR_MS).unref();
  refresh();
  return { refresh, stop, loadStudentProfile, loadCourseDashboard };
}
