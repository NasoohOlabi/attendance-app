import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ASHBAL_ISSUER, LOCAL_ASHBAL_ISSUER } from "../../src/ashbal-oauth.mjs";
import { attendanceOwner, createAshbalAccountStore, createAttendanceStore } from "../../src/attendance-storage.mjs";

const encryption = {
  isAsyncEncryptionAvailable: async () => true,
  encryptStringAsync: async value => Buffer.from(value),
  decryptStringAsync: async bytes => ({ result: bytes.toString() }),
};

for (const host of ["ashbal.up.railway.app", "albouti.up.railway.app"]) {
  test(`migrates ${host} without transferring its grant or losing queued marks`, async t => {
    const dir = await mkdtemp(join(tmpdir(), "issuer-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "account");
    const prod = createAshbalAccountStore(file, encryption);
    const local = createAshbalAccountStore(file, encryption, LOCAL_ASHBAL_ISSUER);
    const profile = { sub: "example", name: "Example", courseId: "one", courses: [{ id: "one", name: "One" }] };
    const old = { ...profile, issuer: `https://${host}/api/auth`, courseRefreshToken: "fake", courseRetryKey: "fake" };
    await prod.save(old);
    assert.equal(await local.read(), null);
    const records = join(dir, "records");
    const queue = [{ id: "pending" }];
    await writeFile(records, JSON.stringify([{ owner: attendanceOwner(old), ashbalQueue: queue }]));
    const current = await prod.read();
    assert.deepEqual(current, { ...profile, issuer: "https://youth.masjid-albouti.net/api/auth" });
    assert.equal(current.issuer, ASHBAL_ISSUER);
    assert.deepEqual(await prod.read(), current);
    const attendance = createAttendanceStore(records);
    assert.deepEqual(await attendance.pendingCheckIns(attendanceOwner(current)), queue);
    assert.deepEqual(await attendance.pendingCheckIns(attendanceOwner({ ...profile, issuer: LOCAL_ASHBAL_ISSUER })), []);
  });
}
