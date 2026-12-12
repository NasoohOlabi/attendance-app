import { attendanceStudentName, createStudentSearch, rosterLabel } from "../student-search.mjs";
import { createSearchEpisode } from "../.generated/useStudentSearchLearning.mjs";

export function createEnrollmentSearch({ students = [], courseRoster, scope }, language, manual = false) {
  const collator = new Intl.Collator(language);
  const primary = student => courseRoster ? student.enrolled : manual || student.printCount > 0;
  const enrolled = students.filter(primary);
  const others = students.filter(student => !primary(student));
  enrolled.sort((a, b) => collator.compare(rosterLabel(a), rosterLabel(b)));
  others.sort((a, b) => collator.compare(attendanceStudentName(a), attendanceStudentName(b)));
  const rank = createStudentSearch(enrolled);
  const rankOthers = createStudentSearch(others);
  const priors = new Map(enrolled.map(student => [student.studentId, student.attendance]));

  return query => {
    const episode = createSearchEpisode(scope, query);
    const { preference } = episode;
    const matches = rank(query, { preference, attendance: id => priors.get(id) ?? 0.5 });
    const remaining = courseRoster && !query.trim() ? [] : rankOthers(query, { preference });
    const ids = matches.concat(remaining).map(student => student.studentId);
    return {
      enrolled: matches, remaining,
      observe() { episode.observe(ids); return episode.cancel; },
      select(id) { episode.select(id, ids); },
    };
  };
}
