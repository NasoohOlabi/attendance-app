import { readFile } from "node:fs/promises";
import { appendSheetRows, getSheetGrid } from "./google.mjs";
import {
  fingerprintSheetRow, isFingerprintHeader, listTemplateFiles, loadIndex,
  parseFingerprintSheet, studentsWithPrints, templatePath,
} from "./store.mjs";

export async function readPrintBackup(dir) {
  const [index, names] = await Promise.all([loadIndex(dir), listTemplateFiles(dir)]);
  const students = studentsWithPrints(index.students, names);
  const owners = new Map();
  for (const student of students) {
    if (!student.studentId) continue;
    for (const file of student.localFiles) {
      const key = file.toLowerCase();
      owners.set(key, owners.has(key) ? null : { file, studentId: student.studentId });
    }
  }
  const prints = [];
  const linked = [...owners.values()].filter(Boolean);
  // Overlap small reads while keeping the number of open files bounded.
  for (let offset = 0; offset < linked.length; offset += 24) {
    const batch = await Promise.all(linked.slice(offset, offset + 24).map(async ({ file, studentId }) => ({
      studentId,
      template: await readFile(templatePath(dir, file), "utf8"),
    })));
    prints.push(...batch.filter(({ template }) => template.trim()));
  }
  return prints;
}

/** Keep prior backups and fill in missing student/template pairs. Re-read the sheet after a failed write. */
export async function backupPrints(client, spreadsheetId, tabId, prints) {
  if (!prints.length) return 0;
  const { rows } = await getSheetGrid(client, spreadsheetId, tabId);
  const existing = parseFingerprintSheet(rows);
  if (!existing.empty && !isFingerprintHeader(rows[0])) throw new Error("Invalid fingerprint backup tab header.");
  const keys = new Set(existing.prints.map(({ studentId, template }) => JSON.stringify([studentId, template.trim()])));
  const missing = [];
  for (const { studentId, template } of prints) {
    const key = JSON.stringify([studentId, template.trim()]);
    if (keys.has(key)) continue;
    missing.push(fingerprintSheetRow(studentId, template, existing.header));
    keys.add(key);
  }
  const count = missing.length;
  if (existing.empty) missing.unshift(existing.header);
  for (let i = 0; i < missing.length; i += 40) {
    await appendSheetRows(client, spreadsheetId, tabId, missing.slice(i, i + 40));
  }
  return count;
}
