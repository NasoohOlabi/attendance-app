import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";

export const ASHBAL_ISSUER = "https://albouti.up.railway.app/api/auth";
export const ASHBAL_CLIENT_ID = "ashbal-attendance-app";
const CALLBACK_PATH = "/oauth/ashbal/callback";
export const LOCAL_ASHBAL_ISSUER = "http://127.0.0.1:5173/api/auth";

export function isAshbalIdentity(value, issuer = ASHBAL_ISSUER) {
  return value?.issuer === issuer &&
    typeof value.sub === "string" && Boolean(value.sub.trim()) &&
    typeof value.name === "string" && Boolean(value.name.trim());
}

export function readAshbalCourses(courses) {
  if (!Array.isArray(courses)) throw new Error("Ashbal returned an invalid course list.");
  const ids = new Set();
  return courses.map(({ id, name }) => {
    if (typeof id !== "string" || !id.trim() || ids.has(id) || typeof name !== "string" || !name.trim()) {
      throw new Error("Ashbal returned an invalid course list.");
    }
    ids.add(id);
    return { id, name };
  });
}

function singleParam(params, key) {
  const values = params.getAll(key);
  return values.length === 1 ? values[0] : null;
}

async function authorizeWithAshbal({ openBrowser, fetch, signal, scope, issuer = ASHBAL_ISSUER }) {
  const resource = `${issuer}/oauth2/userinfo`;
  const deadline = AbortSignal.timeout(5 * 60_000);
  const attempt = AbortSignal.any([deadline, signal]);
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 10_000 });
  server.setTimeout(30_000);
  let redirect;
  let callback;
  function reply(response, status, message) {
    response.writeHead(status, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      Connection: "close",
    });
    response.end(message);
  }

  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening", { signal: attempt });
    redirect = new URL(CALLBACK_PATH, `http://127.0.0.1:${server.address().port}`);
    const code = new Promise((resolve, reject) => {
      attempt.addEventListener("abort", () => reject(attempt.reason), { once: true });
      server.on("error", reject);
      server.on("request", (request, response) => {
        const url = URL.parse(request.url, redirect);
        if (request.method !== "GET" || request.headers.host !== redirect.host ||
          url?.origin !== redirect.origin || url.pathname !== CALLBACK_PATH) {
          return reply(response, 404, "Not found.");
        }
        const params = url.searchParams;
        if (callback || singleParam(params, "state") !== state || singleParam(params, "iss") !== issuer) {
          return reply(response, 400, "Invalid Ashbal sign-in response.");
        }
        const value = singleParam(params, "code");
        const error = singleParam(params, "error");
        if (!(value && !params.has("error")) && !(error && !params.has("code"))) {
          return reply(response, 400, "Invalid Ashbal sign-in response.");
        }
        callback = response;
        if (value) resolve(value);
        else reject(new Error("Ashbal sign-in was declined."));
      });
    });

    const authorization = new URL(`${issuer}/oauth2/authorize`);
    authorization.search = new URLSearchParams({
      response_type: "code",
      client_id: ASHBAL_CLIENT_ID,
      redirect_uri: redirect.href,
      scope,
      resource,
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    });
    // Start both before awaiting so an immediate or cancelled callback is handled.
    const [authorizationCode] = await Promise.all([code, Promise.resolve().then(() => openBrowser(authorization.href))]);
    const request = { redirect: "error", signal: AbortSignal.any([attempt, AbortSignal.timeout(20_000)]), credentials: "omit" };
    const exchange = await fetch(`${issuer}/oauth2/token`, {
      ...request,
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: ASHBAL_CLIENT_ID,
        code: authorizationCode,
        redirect_uri: redirect.href,
        code_verifier: verifier,
        resource,
      }),
    });
    if (!exchange.ok) throw new Error();
    const { access_token: token, refresh_token: refreshToken } = await exchange.json();
    if (typeof token !== "string" || !token) throw new Error();
    const response = await fetch(resource, { ...request, headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error();
    const { sub, name, courses } = await response.json();
    const identity = { issuer, sub, name };
    if (!isAshbalIdentity(identity, issuer)) throw new Error();
    if (scope === "identity attendance:courses") {
      identity.courses = readAshbalCourses(courses);
      if (typeof refreshToken === "string" && refreshToken) identity.courseRefreshToken = refreshToken;
    }
    attempt.throwIfAborted();
    reply(callback, 200, "Ashbal approved sign-in. Return to Masjid Attendance.");
    return { identity, token };
  } catch (error) {
    if (callback) reply(callback, 400, "Ashbal sign-in did not complete. Return to Masjid Attendance.");
    if (signal.aborted) throw new Error("Ashbal sign-in cancelled.");
    if (deadline.aborted) throw new Error("Ashbal sign-in timed out.");
    if (error.message === "Ashbal sign-in was declined.") throw error;
    throw new Error("Could not sign in with Ashbal. Try again.");
  } finally {
    server.close();
    // Let the browser finish reading any response already sent.
    server.closeIdleConnections();
  }
}

export async function signInWithAshbal({ includeCourses = false, ...options }) {
  const scope = includeCourses ? "identity attendance:courses" : "identity";
  const { identity } = await authorizeWithAshbal({ ...options, scope });
  return identity;
}

export async function createStudentWithAshbal({ account, student, issuer = ASHBAL_ISSUER, ...options }) {
  const { identity, token } = await authorizeWithAshbal({ ...options, issuer, scope: "identity attendance:students" });
  if (identity.sub !== account.sub) throw new Error("Choose the same Ashbal account you use in this app.");

  const failure = "Could not confirm student creation in Ashbal. Retry with the same name.";
  const response = await options.fetch(`${issuer}/oauth2/attendance-students`, {
    method: "POST",
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.any([options.signal, AbortSignal.timeout(20_000)]),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ studentId: student.studentId, name: student.studentName }),
  }).catch(() => null);
  if (response?.status === 401 || response?.status === 403) {
    throw new Error("Ashbal administrator access is required to add students.");
  }
  const saved = response?.ok ? await response.json().catch(() => null) : null;
  if (saved?.studentId === student.studentId && saved.name === student.studentName) return student;
  if (options.signal.aborted) throw new Error("Ashbal sign-in cancelled.");
  throw new Error(failure);
}
