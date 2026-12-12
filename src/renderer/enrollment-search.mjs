import { attendanceStudentName, createStudentSearch, normalizeSearchText } from "../student-search.mjs";

// Keep selection learning in this signed-in session. No names or queries are
// written to disk, and changing the account or course starts a new history.
const history = new Map();
let activeContext;

export function createEnrollmentSearch(local, remote, language, context) {
  const extra = new Map(remote.map(student => [student.studentId, student]));
  const candidates = local.map(student => {
    const id = student.ashbalStudentId || student.studentId;
    const match = extra.get(id);
    if (!match) return student;
    // Keep the local key and templates even when the approved roster name changed.
    extra.delete(id);
    return { ...student, studentName: match.studentName, nameQualifier: match.nameQualifier };
  });
  candidates.push(...extra.values());
  const collator = new Intl.Collator(language);
  const printed = candidates.filter(s => s.printCount > 0);
  const others = candidates.filter(s => !s.printCount);
  printed.sort((a, b) => collator.compare(a.studentName, b.studentName));
  others.sort((a, b) => collator.compare(attendanceStudentName(a), attendanceStudentName(b)));
  const searchPrinted = createStudentSearch(printed);
  const searchOthers = createStudentSearch(others);
  const priors = new Map(printed.map(s => [s.studentId, s.attendance]));

  return query => {
    if (context !== activeContext) {
      history.clear();
      activeContext = context;
    }
    const term = normalizeSearchText(query);
    const previous = history.get(term);
    const now = Date.now();
    const preference = id => {
      const result = previous?.get(id);
      if (!result?.selected) return 0;
      const age = Math.max(0, now - result.lastSelectedAt);
      const conversion = result.selected / (Math.max(result.selected, result.viewed) + 3);
      return Math.max(conversion, 0.25) * 0.5 ** (age / (14 * 86400000));
    };
    const enrolled = searchPrinted(query, { preference, attendance: id => priors.get(id) ?? 0.5 });
    const remaining = searchOthers(query, { preference });
    function select(id) {
      if (!/\p{L}/u.test(term) || context !== activeContext) return;
      const stats = previous || new Map();
      for (const studentId of new Set([id, ...enrolled.concat(remaining).slice(0, 64).map(s => s.studentId)])) {
        const row = stats.get(studentId) || { viewed: 0, selected: 0 };
        row.viewed++;
        if (studentId === id) {
          row.selected++;
          row.lastSelectedAt = Date.now();
        }
        stats.set(studentId, row);
      }
      history.delete(term);
      history.set(term, new Map([...stats].sort((a, b) =>
        b[1].selected - a[1].selected || b[1].viewed - a[1].viewed).slice(0, 64)));
      if (history.size > 64) history.delete(history.keys().next().value);
    }
    return { enrolled, remaining, select };
  };
}
