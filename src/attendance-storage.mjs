import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { isAshbalIdentity } from "./ashbal-oauth.mjs";
import { outboxDay } from "./store.mjs";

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

export function createAshbalAccountStore(file, encryption) {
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
      if (!isAshbalIdentity(identity)) throw new Error("The saved Ashbal account could not be opened.");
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
        entry.owner !== record.owner || entry.studentId !== record.studentId || outboxDay(entry.at) !== date);
      await atomicWrite(file, JSON.stringify([...records, record]));
    },
  };
}
