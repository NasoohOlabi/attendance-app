import { createStudentSearch as rankStudents } from "./.generated/rankedStudentSearch.mjs";
import { attendanceStudentName as display, studentDisplayName } from "./.generated/studentSearch.mjs";

const asStudent = student => ({ ...student, name: student.studentName || "" });
export const attendanceStudentName = student => display(asStudent(student));
export const rosterLabel = student => studentDisplayName(asStudent(student));

export function createStudentSearch(students) {
  const rows = students.map(student => ({ ...asStudent(student), original: student }));
  const rank = rankStudents(rows, { displayName: display });
  return (query, ranking) => rank(query, ranking).map(row => row.original);
}
