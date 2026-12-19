import { canonicalAshbalStudentId, studentDisplayName, studentKey } from "./store.mjs";

// Keep only search fields in the encrypted account. Never replace a complete
// offline snapshot with a malformed, partial or cross-course response.
export function readCourseRoster(data, courseId) {
  if (!courseId || data?.courseId !== courseId || !Array.isArray(data.students)) return;
  const rows = new Map();
  for (const student of data.students) {
    const id = canonicalAshbalStudentId(student?.id);
    if (!id || typeof student.name !== "string" || !student.name.trim() ||
        typeof student.enrolled !== "boolean" ||
        [student.firstName, student.lastName, student.nameQualifier].some(
          value => value != null && typeof value !== "string")) return;
    const row = {
      studentId: id, studentName: student.name.trim(), enrolled: student.enrolled,
      firstName: student.firstName?.trim(), lastName: student.lastName?.trim(),
      nameQualifier: student.nameQualifier?.trim(),
    };
    if (rows.has(id) && JSON.stringify(rows.get(id)) !== JSON.stringify(row)) return;
    rows.set(id, row);
  }
  return [...rows.values()];
}

export function searchRoster(snapshot, local, countPrints, prior) {
  // A local template key is a capture target, not a second Ashbal identity.
  // Preserve the registered primary when an explicit link already exists.
  const targets = new Map();
  for (const student of local) {
    const id = canonicalAshbalStudentId(student.studentId) || canonicalAshbalStudentId(student.ashbalStudentId);
    if (!id) continue;
    const count = countPrints(student);
    const previous = targets.get(id);
    targets.set(id, {
      target: !previous || (!previous.count && count) ? student : previous.target,
      count: (previous?.count ?? 0) + count,
    });
  }
  if (snapshot) return snapshot.map(row => {
    const link = targets.get(row.studentId);
    const target = link?.target ?? { studentId: row.studentId, studentName: row.studentName };
    return { target, choice: {
      ...row, key: studentKey(target), printCount: link?.count ?? 0, attendance: prior(row.studentId),
    } };
  });

  // First launch without a snapshot. Preserve the legacy picker, but never
  // choose between unverified namesakes on the operator's behalf.
  const rows = [];
  const byName = new Map();
  for (const student of local) {
    const id = canonicalAshbalStudentId(student.studentId) || canonicalAshbalStudentId(student.ashbalStudentId);
    const link = targets.get(id);
    if (link && link.target !== student) continue;
    const studentName = studentDisplayName(student);
    const name = studentName.trim().replace(/\s+/gu, " ");
    const choice = {
      key: studentKey(student), studentId: student.studentId, studentName, ashbalStudentId: id,
      printCount: link?.count ?? countPrints(student), attendance: prior(student.studentId),
    };
    const previous = byName.get(name);
    if (name && previous) {
      previous.ambiguous = true;
      choice.ambiguous = true;
    }
    byName.set(name, choice);
    rows.push({ target: student, choice });
  }
  return rows;
}
