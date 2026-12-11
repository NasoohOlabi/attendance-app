import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";

export const ASHBAL_ISSUER = "https://albouti.up.railway.app/api/auth";
export const ASHBAL_CLIENT_ID = "ashbal-attendance-app";
const COURSE_SCOPE = "identity attendance:courses";
const CHECKIN_SCOPE = "attendance:checkins";
const PROFILE_SCOPE = "attendance:profiles";
const CALLBACK_PATH = "/oauth/ashbal/callback";
export const LOCAL_ASHBAL_ISSUER = "http://127.0.0.1:5173/api/auth";

export function isAshbalIdentity(value, issuer = ASHBAL_ISSUER) {
  return value?.issuer === issuer &&
    typeof value.sub === "string" && Boolean(value.sub.trim()) &&
    typeof value.name === "string" && Boolean(value.name.trim());
}

export function readAshbalCourses(courses) {
  return readNamedList(courses, "Ashbal returned an invalid course list.");
}

function readNamedList(records, error) {
  if (!Array.isArray(records)) throw new Error(error);
  const ids = new Set();
  return records.map((record) => {
    const { id, name } = record ?? {};
    if (typeof id !== "string" || !id.trim() || ids.has(id) || typeof name !== "string" || !name.trim()) {
      throw new Error(error);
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
    const { access_token: token, refresh_token: refreshToken, scope: grantedScope } = await exchange.json();
    if (typeof token !== "string" || !token) throw new Error();
    const response = await fetch(resource, { ...request, headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error();
    const { sub, name, courses } = await response.json();
    const identity = { issuer, sub, name };
    if (!isAshbalIdentity(identity, issuer)) throw new Error();
    if (scope.startsWith(COURSE_SCOPE)) {
      identity.courses = readAshbalCourses(courses);
      if (typeof refreshToken === "string" && refreshToken) identity.courseRefreshToken = refreshToken;
      const requestedScopes = scope.split(" ");
      const grantedScopes = typeof grantedScope === "string" ? grantedScope.split(" ") : [];
      for (const [permission, key] of [[CHECKIN_SCOPE, "attendanceSync"], [PROFILE_SCOPE, "studentProfiles"]]) {
        if (!requestedScopes.includes(permission)) continue;
        if (!identity.courseRefreshToken || !grantedScopes.includes(permission)) throw new Error();
        identity[key] = true;
      }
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

export async function signInWithAshbal({ includeCourses = false, includeCheckIns = false, includeProfiles = false, ...options }) {
  const scope = includeCourses ? [
    COURSE_SCOPE, includeCheckIns && CHECKIN_SCOPE, includeProfiles && PROFILE_SCOPE,
  ].filter(Boolean).join(" ") : "identity";
  const { identity } = await authorizeWithAshbal({ ...options, scope });
  return identity;
}

async function requestAshbalStudents({ account, issuer = ASHBAL_ISSUER, body, query, ...options }) {
  const { identity, token } = await authorizeWithAshbal({ ...options, issuer, scope: "identity attendance:students" });
  if (identity.sub !== account.sub) throw new Error("Choose the same Ashbal account you use in this app.");

  const url = new URL(`${issuer}/oauth2/attendance-students${query === undefined ? "" : "/search"}`);
  if (query !== undefined) url.searchParams.set("query", query);
  const response = await options.fetch(url.href, {
    method: body ? "POST" : "GET",
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.any([options.signal, AbortSignal.timeout(20_000)]),
    headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  }).catch(() => null);
  if (options.signal.aborted) throw new Error("Ashbal sign-in cancelled.");
  if (response?.status === 401 || response?.status === 403) {
    if (query !== undefined) throw new Error("Ashbal administrator access is required to search the roster.");
    throw new Error("Ashbal administrator access is required to add students.");
  }
  return response;
}

export async function searchAshbalStudents(options) {
  const response = await requestAshbalStudents(options);
  if (response?.status === 404 || response?.status === 405) {
    throw new Error("This Ashbal server does not support roster search yet.");
  }
  const message = "Could not search Ashbal students.";
  if (!response?.ok) throw new Error(message);
  const data = await response.json().catch(() => null);
  return readNamedList(data?.students, message).map((student, index) => {
    const qualifier = data.students[index].nameQualifier;
    return { ...student, nameQualifier: typeof qualifier === "string" ? qualifier : "" };
  });
}

export async function listAshbalEnrollmentTeachers(options) {
  const response = await requestAshbalStudents(options);
  try {
    if (response?.ok) {
      const { teachers } = await response.json();
      return readNamedList(teachers, "Could not load teachers from Ashbal.");
    }
  } catch {
    // Treat any malformed response as a failed lookup.
  }
  throw new Error("Could not load teachers from Ashbal.");
}

const studentNameErrors = new Map([
  ["student_last_name_required", "Enter the student's last name."],
  ["student_father_name_required", "A student with this name already exists. Enter the father's name."],
  ["student_birth_year_required", "A student with these names already exists. Enter the birth year."],
  ["student_name_duplicate", "A student with these names and birth year already exists."],
]);

export async function createStudentWithAshbal({ student, ...options }) {
  const response = await requestAshbalStudents({ ...options, body: student });
  const data = await response?.json().catch(() => null);
  const name = `${student.firstName} ${student.lastName}`;
  if (response?.ok && data?.studentId === student.studentId && data.name === name) {
    return { studentId: student.studentId, studentName: name };
  }
  if (response?.status === 400 || response?.status === 409) {
    const message = studentNameErrors.get(data?.error);
    if (message) throw new Error(message);
    if (response.status === 400) throw new Error("Ashbal rejected the student details. Check the form and try again.");
  }
  throw new Error("Could not confirm student creation in Ashbal. Retry with the same details.");
}
