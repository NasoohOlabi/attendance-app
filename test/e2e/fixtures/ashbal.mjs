import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export const enrollmentTeacher = { id: "12345678-9abc-4def-8123-456789abcdef", name: "Example Teacher" };
export const outsideCourseStudent = { id: "d85a9af2-b6d8-4500-951c-82986591da07", name: "Ashbal Student", nameQualifier: "Parent name" };
export const deviceAshbalStudent = { id: "259bf2c9-250f-4f2c-9e45-c7799af56bc8", name: "Ashbal Student Example" };
const checkInScope = "identity attendance:courses attendance:checkins";
const profileScope = "identity attendance:courses attendance:profiles";
const combinedScope = `${checkInScope} attendance:profiles`;
const renewableScopes = ["identity attendance:courses", checkInScope, profileScope, combinedScope];
const refreshPrefix = "synthetic-course-grant:";
export const syntheticStudentPhone = "+1 202 555 0146";

export function mockAshbal(net, shell) {
  const prodIssuer = "https://youth.masjid-albouti.net/api/auth";
  const devIssuer = "http://127.0.0.1:5173/api/auth";
  let issuer = prodIssuer;
  const identityResource = () => issuer + "/oauth2/userinfo";
  const fetch = net.fetch.bind(net);
  let authorization;
  let subject;
  globalThis.ashbalTestAppliedCheckIns = new Map();
  globalThis.ashbalTestOffline = Boolean(process.env.ATTENDANCE_E2E_ASHBAL_OFFLINE);
  globalThis.ashbalTestLaunches = 0;
  globalThis.ashbalTestExchanges = 0;
  globalThis.ashbalTestSubject = "test-account";
  globalThis.ashbalTestStudentRequests = [];
  globalThis.ashbalTestCheckIns = [];
  globalThis.ashbalTestResolutions = [];
  globalThis.ashbalTestProfileRequests = [];
  globalThis.ashbalTestBrowserLinks = [];
  globalThis.ashbalTestDashboardRequests = [];
  globalThis.ashbalComplete = async (overrides = {}) => {
    const callback = new URL(authorization.get("redirect_uri"));
    callback.search = new URLSearchParams({ code: "synthetic-code", state: authorization.get("state"), iss: issuer, ...overrides });
    if (overrides.code === null) callback.searchParams.delete("code");
    const response = await globalThis.fetch(callback);
    await response.text();
    return response.status;
  };
  shell.openExternal = async (href) => {
    if (globalThis.ashbalTestOffline) throw new Error("Ashbal is offline in this fixture.");
    const url = new URL(href);
    issuer = globalThis.ashbalExpectedIssuer || prodIssuer;
    assert.ok([prodIssuer, devIssuer].includes(issuer));
    if (url.pathname === "/" && url.searchParams.get("page") === "app") {
      assert.equal(url.origin, new URL(issuer).origin);
      globalThis.ashbalTestBrowserLinks.push(url.href);
      return;
    }
    assert.equal(url.origin + url.pathname, issuer + "/oauth2/authorize");
    authorization = url.searchParams;
    const callback = new URL(authorization.get("redirect_uri"));
    assert.equal(callback.hostname, "127.0.0.1");
    assert.equal(callback.pathname, "/oauth/ashbal/callback");
    assert.equal(authorization.get("client_id"), "ashbal-attendance-app");
    assert.equal(authorization.get("response_type"), "code");
    assert.equal(authorization.get("code_challenge_method"), "S256");
    assert.ok(["identity attendance:students", combinedScope].includes(authorization.get("scope")));
    assert.equal(authorization.get("resource"), identityResource());
    globalThis.ashbalTestLaunches += 1;
    if (!globalThis.ashbalTestHold) {
      // A real browser opens immediately and follows the redirect independently.
      void globalThis.ashbalComplete().catch((error) => console.error(error));
    }
  };
  net.fetch = async (url, options) => {
    // A saved account can renew in either environment before any browser launch.
    if (options?.body?.get?.("grant_type") === "refresh_token") {
      issuer = url === devIssuer + "/oauth2/token" ? devIssuer : prodIssuer;
    }
    if (url === new URL("/health", devIssuer).href) {
      if (globalThis.ashbalTestLocalOffline) throw new Error("Local Ashbal is offline in this fixture.");
      return Response.json({ ok: true });
    }
    if (globalThis.ashbalTestOffline && String(url).startsWith(issuer + "/")) {
      throw new Error("Ashbal is offline in this fixture.");
    }
    if ([prodIssuer, devIssuer].some(origin => url === origin + "/oauth2/revoke")) {
      globalThis.ashbalRevoked = options.method === "POST" && options.credentials === "omit" &&
        options.body.get("token_type_hint") === "refresh_token" && options.body.get("token").startsWith(refreshPrefix);
      return new Response(null, { status: 200 });
    }
    if (url === issuer + "/oauth2/token") {
      assert.equal(options.method, "POST");
      assert.equal(options.redirect, "error");
      assert.equal(options.body.get("client_id"), "ashbal-attendance-app");
      assert.equal(options.body.get("resource"), identityResource());
      if (options.body.get("grant_type") === "refresh_token") {
        globalThis.ashbalHasRetryKey = options.body.get("desktop_retry")?.length === 43;
        const refreshToken = options.body.get("refresh_token");
        const scope = refreshToken.slice(refreshPrefix.length);
        assert.ok(refreshToken.startsWith(refreshPrefix) && renewableScopes.includes(scope));
        return Response.json({ refresh_token: refreshToken, scope, expires_in: 300, access_token: "synthetic-checkin-token" });
      }
      assert.equal(options.body.get("grant_type"), "authorization_code");
      assert.equal(options.body.get("code"), "synthetic-code");
      assert.equal(options.body.get("redirect_uri"), authorization.get("redirect_uri"));
      assert.equal(createHash("sha256").update(options.body.get("code_verifier")).digest("base64url"), authorization.get("code_challenge"));
      subject = globalThis.ashbalTestSubject;
      globalThis.ashbalTestExchanges += 1;
      const scope = globalThis.ashbalTestGrantedScope ?? authorization.get("scope");
      return Response.json({ access_token: "synthetic-identity-token",
        ...(renewableScopes.includes(scope) && { refresh_token: refreshPrefix + scope, scope, expires_in: 300 }) });
    }
    if (url === identityResource()) {
      assert.equal(options.headers.Authorization, "Bearer synthetic-identity-token");
      return Response.json({
        sub: subject,
        name: subject === "test-account" ? "Ashbal Example" : "Other Account",
        ...(authorization.get("scope").includes("attendance:courses")
          ? { courses: globalThis.ashbalTestCourses || [{ id: "dawn", name: "Dawn" }, { id: "evening", name: "Evening" }] }
          : {}),
      });
    }
    if (url === issuer + "/oauth2/attendance-courses") {
      // Exercise check-ins while course refresh is unavailable. No live socket.
      return new Response(null, { status: 503 });
    }
    if (String(url).startsWith(issuer + "/oauth2/attendance-roster?")) {
      assert.equal(options.headers.Authorization, "Bearer synthetic-checkin-token");
      assert.equal(options.cache, "no-store");
      assert.equal(options.credentials, "omit");
      const courseId = new URL(url).searchParams.get("courseId");
      const students = globalThis.ashbalTestRosters?.[courseId];
      return students ? Response.json({ courseId, students }) : new Response(null, { status: 503 });
    }
    if (url === issuer + "/oauth2/attendance-resolve") {
      assert.equal(options.method, "POST");
      assert.equal(options.headers.Authorization, "Bearer synthetic-checkin-token");
      assert.equal(options.credentials, "omit");
      assert.equal(options.cache, "no-store");
      const request = JSON.parse(options.body);
      globalThis.ashbalTestResolutions.push(request);
      if (globalThis.ashbalTestResolveOffline) return new Response(null, { status: 503 });
      return Response.json({ studentId: request.name === "Legacy Student" ? deviceAshbalStudent.id : null });
    }
    if (url === issuer + "/oauth2/attendance-checkins") {
      assert.equal(options.method, "POST");
      assert.equal(options.headers.Authorization, "Bearer synthetic-checkin-token");
      assert.equal(options.credentials, "omit");
      const request = JSON.parse(options.body);
      globalThis.ashbalTestCheckIns.push(request);
      if (globalThis.ashbalTestIneligible === request.studentId) return new Response(null, { status: 422 });
      if (globalThis.ashbalTestCheckInsOffline) return new Response(null, { status: 503 });
      const attendance = globalThis.ashbalTestAttendance;
      if (attendance) {
        const appliedCheckIns = globalThis.ashbalTestAppliedCheckIns;
        const applied = appliedCheckIns.get(request.id);
        if (applied) {
          assert.deepEqual(request, applied);
          return Response.json({ status: "synced" });
        }
        const key = JSON.stringify([request.courseId, request.date, request.studentId]);
        if (request.undoOf) {
          if (attendance[key] !== request.undoOf) return Response.json({ status: "unchanged" });
          delete attendance[key];
        } else {
          if (attendance[key]) return Response.json({ status: "unchanged" });
          attendance[key] = request.id;
        }
        appliedCheckIns.set(request.id, request);
        if (globalThis.ashbalTestLoseCheckInResponse) {
          globalThis.ashbalTestLoseCheckInResponse = false;
          globalThis.ashbalTestCheckInsOffline = true;
          return new Response(null, { status: 503 });
        }
      }
      return Response.json({ status: request.studentId === globalThis.ashbalTestExistingMark ? "unchanged" : "synced" });
    }
    if (String(url).startsWith(issuer + "/oauth2/attendance-profile?")) {
      assert.equal(options.headers.Authorization, "Bearer synthetic-checkin-token");
      assert.equal(options.credentials, "omit");
      assert.equal(options.cache, "no-store");
      const id = new URL(url).searchParams.get("studentId");
      globalThis.ashbalTestProfileRequests.push(id);
      const saved = globalThis.ashbalTestStudents?.[id];
      if (saved) return Response.json({
        whatsapp: saved.whatsapp, fatherName: saved.fatherName, birthYear: saved.birthYear,
        teacherName: saved.teacherId === enrollmentTeacher.id ? enrollmentTeacher.name : null,
      });
      return Response.json({
        whatsapp: id === deviceAshbalStudent.id ? syntheticStudentPhone : null,
        fatherName: "Example Parent", group: "Morning", teacherName: enrollmentTeacher.name, birthYear: 2011,
      });
    }
    if (String(url).startsWith(issuer + "/oauth2/attendance-dashboard?")) {
      assert.equal(options.headers.Authorization, "Bearer synthetic-checkin-token");
      assert.equal(options.credentials, "omit");
      assert.equal(options.cache, "no-store");
      const courseId = new URL(url).searchParams.get("courseId");
      globalThis.ashbalTestDashboardRequests.push(courseId);
      if (globalThis.ashbalTestUnavailableCourse === courseId) return new Response(null, { status: 503 });
      const attendance = globalThis.ashbalTestAttendance;
      const days = new Map();
      for (const key of Object.keys(attendance ?? {})) {
        const [course, date] = JSON.parse(key);
        if (course === courseId) days.set(date, (days.get(date) ?? 0) + 1);
      }
      return Response.json({ days: globalThis.ashbalTestDashboardDays?.[courseId] ??
        [...days.keys()].sort().map(date => ({ date, count: days.get(date) })) });
    }
    if (url === issuer + "/oauth2/attendance-students") {
      assert.equal(authorization.get("scope"), "identity attendance:students");
      assert.equal(options.headers.Authorization, "Bearer synthetic-identity-token");
      assert.equal(options.credentials, "omit");
      if (options.method === "GET") return Response.json({ teachers: [enrollmentTeacher] });
      assert.equal(options.method, "POST");
      const student = JSON.parse(options.body);
      globalThis.ashbalTestStudentRequests.push(student);
      const status = globalThis.ashbalTestStudentError;
      if (!status && globalThis.ashbalTestStudents) globalThis.ashbalTestStudents[student.studentId] = student;
      return status ? Response.json({ error: globalThis.ashbalTestStudentErrorCode }, { status })
        : Response.json({ studentId: student.studentId, name: `${student.firstName} ${student.lastName}` });
    }
    return fetch(url, options);
  };
}
