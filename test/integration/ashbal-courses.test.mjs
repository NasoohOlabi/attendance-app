import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { test } from "node:test";
import { syncAshbalCourses } from "../../src/ashbal-courses.mjs";

const first = [{ id: "course-a", name: "First course" }];
const second = [{ id: "course-b", name: "Second course" }];

class CourseSocket extends EventEmitter {
  active = false;
  connect() {
    this.active = true;
    this.emit("connect");
  }
  disconnect() {
    this.active = false;
  }
}

test("Ashbal refresh persists the rotated grant and coalesces live course changes", { timeout: 3000 }, async (t) => {
  const socket = new CourseSocket();
  const events = new EventEmitter();
  const reads = [];
  let grant;
  let hold;
  let courses = first;
  const sync = syncAshbalCourses({
    refreshToken: "synthetic-refresh-start",
    fetch: async (url, request) => {
      if (url.endsWith("/token")) {
        assert.equal(request.body.get("grant_type"), "refresh_token");
        assert.equal(request.body.get("refresh_token"), "synthetic-refresh-start");
        return Response.json({ access_token: "synthetic-bearer", refresh_token: "synthetic-refresh-next", expires_in: 300 });
      }
      assert.ok(url.endsWith("/attendance-courses"));
      assert.equal(grant, "synthetic-refresh-next");
      assert.equal(request.headers.Authorization, "Bearer synthetic-bearer");
      const snapshot = courses;
      reads.push(snapshot);
      events.emit("read", reads.length);
      if (hold) await hold;
      return Response.json({ courses: snapshot });
    },
    saveRefreshToken: (value) => { grant = value; },
    updateCourses: (value) => events.emit("update", value),
    endAccess: () => assert.fail("Access should still be valid"),
    connect: (url, options) => {
      assert.equal(new URL(url).pathname, "/");
      assert.deepEqual(options.auth, { token: "synthetic-bearer" });
      assert.equal(options.extraHeaders.Authorization, "Bearer synthetic-bearer");
      return socket;
    },
  });
  t.after(() => sync.stop());
  assert.deepEqual(await once(events, "update"), [first]);
  assert.deepEqual(await once(events, "update"), [first]); // Reconcile on socket connect.

  const paused = Promise.withResolvers();
  hold = paused.promise;
  const read = once(events, "read");
  socket.emit("workspace:changed");
  socket.emit("workspace:changed");
  assert.deepEqual(await read, [3]);
  courses = second;
  socket.emit("workspace:changed");
  socket.emit("workspace:changed");
  hold = undefined;
  paused.resolve();
  assert.deepEqual(await once(events, "update"), [first]);
  assert.deepEqual(await once(events, "update"), [second]);
  assert.deepEqual(reads, [first, first, first, second]);
  sync.stop();
  assert.equal(socket.active, false);
  assert.equal(socket.listenerCount("workspace:changed"), 0);
});

test("roster refresh catches changes during an offline read and reconnects without a search", { timeout: 3000 }, async t => {
  const socket = new CourseSocket();
  const events = new EventEmitter();
  const paused = Promise.withResolvers();
  let requests = 0;
  let revision = 1;
  const sync = syncAshbalCourses({
    refreshToken: "synthetic-roster",
    saveRefreshToken() {},
    updateCourses() {},
    connect: () => socket,
    fetch: async (url, request) => {
      if (url.endsWith("/token")) return Response.json({
        access_token: "synthetic-bearer", refresh_token: "synthetic-next", expires_in: 300,
      });
      if (url.endsWith("/attendance-courses")) return Response.json({ courses: first });
      assert.equal(new URL(url).pathname, "/api/auth/oauth2/attendance-roster");
      assert.equal(new URL(url).searchParams.get("courseId"), "course-a");
      assert.equal(request.headers.Authorization, "Bearer synthetic-bearer");
      assert.equal(request.cache, "no-store");
      if (++requests === 1) {
        events.emit("reading");
        await paused.promise;
        throw new Error("Offline");
      }
      return Response.json({ revision });
    },
    refreshRoster: async (read, signal) => {
      const row = await read("attendance-roster", "courseId", "course-a", signal);
      events.emit("snapshot", row.revision);
    },
  });
  t.after(() => sync.stop());
  await once(events, "reading");
  socket.emit("workspace:changed");
  revision++;
  socket.emit("workspace:changed");
  paused.resolve();
  assert.deepEqual(await once(events, "snapshot"), [2]);
  revision++;
  socket.emit("connect");
  assert.deepEqual(await once(events, "snapshot"), [3]);
});

test("a revoked Ashbal grant ends access without starting a socket", { timeout: 1500 }, async (t) => {
  const ended = Promise.withResolvers();
  const sync = syncAshbalCourses({
    refreshToken: "synthetic-revoked-refresh",
    fetch: async () => Response.json({ error: "invalid_grant" }, { status: 400 }),
    saveRefreshToken: () => assert.fail("A denied token should not be saved"),
    updateCourses: () => assert.fail("A denied request should not update courses"),
    endAccess: ended.resolve,
    connect: () => assert.fail("A denied token should not start a socket"),
  });
  t.after(() => sync.stop());
  await ended.promise;
});

test("parallel profile requests share a refresh and wait for its saved grant", async (t) => {
  const saved = Promise.withResolvers();
  const saving = Promise.withResolvers();
  let exchanges = 0;
  const profiles = [];
  const sync = syncAshbalCourses({
    refreshToken: "synthetic-refresh-start",
    fetch: async (url, request) => {
      if (url.endsWith("/token")) {
        exchanges += 1;
        return Response.json({ access_token: "synthetic-bearer", refresh_token: "synthetic-refresh-next", expires_in: 300 });
      }
      if (url.endsWith("/attendance-courses")) return new Response(null, { status: 503 });
      assert.equal(new URL(url).pathname, "/api/auth/oauth2/attendance-profile");
      assert.equal(request.headers.Authorization, "Bearer synthetic-bearer");
      assert.equal(request.cache, "no-store");
      profiles.push(new URL(url).searchParams.get("studentId"));
      return Response.json({ whatsapp: "+1 202 555 0146", fatherName: null, birthYear: null, group: null, teacherName: null });
    },
    saveRefreshToken: (token) => {
      assert.equal(token, "synthetic-refresh-next");
      saving.resolve();
      return saved.promise;
    },
    updateCourses: () => assert.fail("The course request should fail"),
    endAccess: () => assert.fail("The grant should still be valid"),
  });
  t.after(() => sync.stop());
  const first = sync.loadStudentProfile("student-a", new AbortController().signal);
  const second = sync.loadStudentProfile("student-b", new AbortController().signal);
  await saving.promise;
  assert.equal(exchanges, 1);
  assert.deepEqual(profiles, []);
  saved.resolve();
  const [a, b] = await Promise.all([first, second]);
  assert.deepEqual(profiles, ["student-a", "student-b"]);
  assert.equal(a.phone, "+1 202 555 0146");
  assert.deepEqual(b, a);
});
