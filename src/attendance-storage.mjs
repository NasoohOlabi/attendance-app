import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ASHBAL_ISSUER, isAshbalIdentity } from "./ashbal-oauth.mjs";
import { attendanceStamp, clockFromStamp, outboxDay } from "./store.mjs";

const LEGACY_ASHBAL_ISSUER = "https://ashbal.up.railway.app/api/auth";

export function attendanceOwner(identity) {
  // Both deployments use the same account subjects. Preserve the existing
  // local owner key across the OAuth hostname change.
  const issuer = identity.issuer === ASHBAL_ISSUER ? LEGACY_ASHBAL_ISSUER : identity.issuer;
  return createHash("sha256").update(JSON.stringify([issuer, identity.sub])).digest("hex");
}

async function atomicWrite(file, bytes, signal) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
    signal?.throwIfAborted();
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function readIfPresent(file) {
  try { return await readFile(file); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

export function createAshbalAccountStore(file, encryption, issuer = ASHBAL_ISSUER) {
  async function save(identity, signal) {
    if (!await encryption.isAsyncEncryptionAvailable()) throw new Error("Windows secure storage is unavailable.");
    const bytes = await encryption.encryptStringAsync(JSON.stringify(identity));
    await atomicWrite(file, bytes, signal);
  }
  return {
    save,
    clear: () => rm(file, { force: true }),
    async read() {
      const bytes = await readIfPresent(file);
      if (!bytes) return null;
      const decrypted = await encryption.decryptStringAsync(bytes);
      const identity = JSON.parse(decrypted.result);
      const legacy = isAshbalIdentity(identity, LEGACY_ASHBAL_ISSUER);
      // Earlier Dev builds could store a hosted identity in the local slot.
      if (issuer !== ASHBAL_ISSUER && (legacy || isAshbalIdentity(identity))) return null;
      const isLegacyProd = issuer === ASHBAL_ISSUER && legacy;
      if (!isLegacyProd && !isAshbalIdentity(identity, issuer)) {
        throw new Error("The saved Ashbal account could not be opened.");
      }
      if (decrypted.shouldReEncrypt) await save(identity);
      return identity;
    },
  };
}

export function createAttendanceStore(file) {
  async function read() {
    const raw = await readIfPresent(file);
    const records = raw ? JSON.parse(raw.toString("utf8")) : [];
    if (!Array.isArray(records)) throw new Error("The local attendance file is invalid.");
    return records;
  }

  return {
    read,
    async mark(record) {
      // The app serializes marks with its scanner and manual attendance lock.
      const date = outboxDay(record.at);
      const records = (await read()).filter((entry) =>
        entry.owner !== record.owner || entry.courseId !== record.courseId || entry.studentId !== record.studentId || outboxDay(entry.at) !== date);
      await atomicWrite(file, JSON.stringify([...records, record]));
    },
  };
}

export function summarizeAttendance(records, owner, now = new Date()) {
  const today = outboxDay(now);
  const days = new Map();
  const present = new Map();
  let lastAt;
  let day;
  let time;
  for (const record of records.filter((entry) => entry.owner === owner).sort((a, b) => a.at.localeCompare(b.at))) {
    if (day === undefined || lastAt !== record.at) {
      lastAt = record.at;
      day = outboxDay(record.at);
      time = undefined;
    }
    if (!days.has(day)) days.set(day, new Set());
    const students = days.get(day);
    if (record.kind === "absent") {
      students.delete(record.studentId);
      if (day === today) present.delete(record.studentId);
      continue;
    }
    if (!day) throw new RangeError("Invalid time value");
    students.add(record.studentId);
    if (day === today) {
      time ??= clockFromStamp(attendanceStamp(new Date(record.at)));
      present.set(record.studentId, {
        studentId: record.studentId,
        name: record.studentName || record.studentId,
        time,
      });
    }
  }
  return {
    present: [...present.values()],
    dashboard: [...days].slice(-14).map(([label, students]) => ({ label, count: students.size })),
  };
}
