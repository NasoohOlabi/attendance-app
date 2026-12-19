import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ASHBAL_ISSUER, isAshbalIdentity } from "./ashbal-oauth.mjs";
import { attendanceStamp, canonicalAshbalStudentId, clockFromStamp, outboxDay, replaceFile, studentDisplayName } from "./store.mjs";

const ORIGINAL_ISSUER = "https://ashbal.up.railway.app/api/auth";
const legacyIssuers = [ORIGINAL_ISSUER, "https://albouti.up.railway.app/api/auth"];

export function attendanceOwner(identity) {
  // All production hosts share subjects and the original on-disk owner key.
  const issuer = identity.issuer === ASHBAL_ISSUER || legacyIssuers.includes(identity.issuer)
    ? ORIGINAL_ISSUER : identity.issuer;
  return createHash("sha256").update(JSON.stringify([issuer, identity.sub])).digest("hex");
}

async function atomicWrite(file, bytes, signal) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
    await replaceFile(temporary, file, signal);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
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
      const legacy = legacyIssuers.some(old => isAshbalIdentity(identity, old));
      // Earlier Dev builds could store a hosted identity in the local slot.
      if (issuer !== ASHBAL_ISSUER && (legacy || isAshbalIdentity(identity))) return null;
      if (legacy) {
        // Keep offline access, but require a new grant before syncing.
        const { courseRefreshToken, courseRetryKey, ...profile } = identity;
        const migrated = { ...profile, issuer: ASHBAL_ISSUER };
        await save(migrated);
        return migrated;
      }
      if (!isAshbalIdentity(identity, issuer)) {
        throw new Error("The saved Ashbal account could not be opened.");
      }
      if (decrypted.shouldReEncrypt) await save(identity);
      return identity;
    },
  };
}

// Match Ashbal's five previous session dates. Local "absent" rows are undos,
// so they are not evidence of a recorded absence.
export function attendancePriors(records, owner, courseId, now = new Date()) {
  const today = outboxDay(now);
  const sessions = new Map();
  for (const record of records) {
    if (record.owner !== owner || record.courseId !== courseId || record.kind !== "present") continue;
    const date = outboxDay(record.at);
    if (!date || date === today || new Date(record.at) >= now) continue;
    const [day, month, year] = date.split("/").map(Number);
    const stamp = Date.UTC(year, month - 1, day);
    if (!sessions.has(stamp)) sessions.set(stamp, new Set());
    sessions.get(stamp).add(record.studentId);
  }
  const recent = [...sessions.keys()].sort((a, b) => b - a).slice(0, 5);
  const counts = new Map();
  for (const date of recent) {
    for (const id of sessions.get(date)) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return id => {
    const present = counts.get(id) || 0;
    return (present + 1) / (present + 2);
  };
}

function enqueue(record, studentId, undoOf, id = randomUUID()) {
  const operation = {
    id, courseId: record.courseId, studentId,
    date: outboxDay(record.at).split("/").reverse().join("-"), at: record.at,
    ...(undoOf && { undoOf }),
  };
  (record.ashbalQueue ??= []).push(operation);
  record.ashbalSync = "pending";
  if (!undoOf) record.ashbalCheckIn = { id: operation.id, studentId };
}

// Only exact, unique full names can be resolved without an explicit link.
export function checkInIdentity(mark, roster) {
  const student = roster.find(row => row.studentId === mark.studentId);
  const id = canonicalAshbalStudentId(mark.studentId) || canonicalAshbalStudentId(student?.ashbalStudentId);
  if (id) return { id };
  const fullName = row => studentDisplayName(row).replace(/\s+/gu, " ");
  const name = fullName(mark);
  if (!student || !name.includes(" ") || name.length > 256 || fullName(student) !== name ||
      roster.some(row => row.studentId !== mark.studentId && fullName(row) === name)) return {};
  return { name };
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
    async mark(record, { checkInStudentId, needsAshbalLink, undoCheckIn } = {}, currentRecords) {
      // The app serializes marks with its scanner and manual attendance lock.
      const date = outboxDay(record.at);
      let previous;
      const records = (currentRecords ?? await read()).filter((entry) => {
        const sameMark = entry.owner === record.owner && entry.courseId === record.courseId &&
          entry.studentId === record.studentId && outboxDay(entry.at) === date;
        if (sameMark) previous = entry;
        return !sameMark;
      });
      record = { ...record };
      if (previous?.ashbalQueue?.length) record.ashbalQueue = previous.ashbalQueue;
      const target = undoCheckIn ? previous?.ashbalCheckIn : undefined;
      if (checkInStudentId || target) enqueue(record, target?.studentId || checkInStudentId, target?.id);
      else if (needsAshbalLink) record.ashbalSync = "resolving";
      records.push(record);
      await atomicWrite(file, JSON.stringify(records));
      return records;
    },
    async unresolvedCheckIns(owner, courses, now = new Date()) {
      const today = outboxDay(now);
      return (await read()).filter(row => row.owner === owner && row.kind === "present" &&
        row.courseId && courses.some(course => course.id === row.courseId) && !row.ashbalCheckIn &&
        (row.ashbalSync === "resolving" ||
          ((!row.ashbalSync || ["unlinked", "review"].includes(row.ashbalSync)) && outboxDay(row.at) === today)));
    },
    async resolveCheckIn(mark, studentId) {
      // Re-read under the attendance lock. An undo or a new scan may have
      // replaced the mark while the name lookup was in flight.
      const records = await read();
      const row = records.find(entry => entry.owner === mark.owner && entry.courseId === mark.courseId &&
        entry.studentId === mark.studentId && entry.at === mark.at && entry.kind === "present" &&
        entry.ashbalSync === mark.ashbalSync && !entry.ashbalCheckIn);
      if (!row) return false;
      if (studentId) enqueue(row, studentId);
      else row.ashbalSync = "review";
      await atomicWrite(file, JSON.stringify(records));
      return true;
    },
    async retryEnrolledCheckIns(owner, courseId, roster, now = new Date()) {
      // Older versions collapsed all rejections into "problem". Give these
      // and new eligibility failures one replay after a fresh enrollment check.
      const today = outboxDay(now);
      const enrolled = new Set(roster.filter(row => row.enrolled).map(row => row.studentId));
      const records = await read();
      let changed = false;
      for (const row of records) {
        const checkIn = row.ashbalCheckIn;
        if (row.owner !== owner || row.courseId !== courseId || row.kind !== "present" ||
            !["problem", "ineligible"].includes(row.ashbalSync) || row.ashbalQueue?.length ||
            !checkIn?.id || checkIn.retried || !enrolled.has(checkIn.studentId) || outboxDay(row.at) !== today) continue;
        enqueue(row, checkIn.studentId, undefined, checkIn.id);
        row.ashbalCheckIn.retried = true;
        changed = true;
      }
      if (!changed) return;
      await atomicWrite(file, JSON.stringify(records));
      return records;
    },
    async pendingCheckIns(owner) {
      return (await read()).filter((entry) => entry.owner === owner).flatMap((entry) => entry.ashbalQueue || []);
    },
    async settleCheckIns(owner, statuses) {
      const records = await read();
      let changed = false;
      for (const record of records) {
        const queue = record.ashbalQueue;
        if (record.owner !== owner || !queue?.length) continue;
        const pending = queue.filter(({ id }) => !statuses.has(id));
        if (pending.length === queue.length) continue;
        const latest = queue.at(-1).id;
        if (record.ashbalSync === "pending" && statuses.has(latest)) record.ashbalSync = statuses.get(latest);
        if (pending.length) record.ashbalQueue = pending;
        else delete record.ashbalQueue;
        changed = true;
      }
      if (!changed) return;
      await atomicWrite(file, JSON.stringify(records));
      return records;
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
        name: studentDisplayName(record),
        time,
        ...(record.ashbalCheckIn && { ashbalStudentId: record.ashbalCheckIn.studentId }),
        ...(record.ashbalSync && { ashbalSync: record.ashbalSync }),
      });
    }
  }
  return {
    present: [...present.values()],
    dashboard: [...days].slice(-14).map(([label, students]) => ({ label, count: students.size })),
  };
}
