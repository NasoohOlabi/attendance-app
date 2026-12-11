import { io } from "socket.io-client";
import { ASHBAL_CLIENT_ID, ASHBAL_ISSUER, readAshbalCourses } from "./ashbal-oauth.mjs";

const REPAIR_MS = 60_000;
const COALESCE_MS = 40;
const TOKEN_MARGIN_MS = 15_000;

export function syncAshbalCourses({ issuer = ASHBAL_ISSUER, refreshToken, fetch, saveRefreshToken, updateCourses, endAccess, syncCheckIns, connect = io }) {
  const stopped = new AbortController();
  let accessToken;
  let pendingGrant;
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

  async function denyAccess() {
    try { await endAccess(stopped.signal); }
    finally { stop(); }
  }

  async function read() {
    const request = {
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.any([stopped.signal, AbortSignal.timeout(20_000)]),
    };
    if (Date.now() + TOKEN_MARGIN_MS >= expiresAt) {
      if (!pendingGrant) {
        const exchange = await fetch(`${issuer}/oauth2/token`, {
          ...request,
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
    }

    await syncCheckIns?.(sendCheckIn, stopped.signal)?.catch(() => undefined);
    if (stopped.signal.aborted) return;
    const response = await fetch(`${issuer}/oauth2/attendance-courses`, {
      ...request,
      signal: AbortSignal.any([stopped.signal, AbortSignal.timeout(20_000)]),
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

  async function sendCheckIn(operation) {
    const response = await fetch(`${issuer}/oauth2/attendance-checkins`, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.any([stopped.signal, AbortSignal.timeout(20_000)]),
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(operation),
    });
    if ([400, 409, 422].includes(response.status)) return "problem";
    if (!response.ok) return;
    const { status } = await response.json();
    if (status === "synced" || status === "unchanged") return status;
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
  return { refresh, stop };
}
