import { ChevronRight, Fingerprint } from "lucide-react";
import { Button, StudentLabel, Text } from "../ui.tsx";
import { attendanceStudentName } from "../../student-search.mjs";

export function SearchSection({ title, students, count = students.length, locked, choose, manual }) {
  if (!students.length) return null;
  return <section className="enrollment-section">
    {title && <h2><Text>{title}</Text><span className="count">{count}</span></h2>}
    <ul className="student-list">
      {students.map(student => <li key={student.key}>
        <Button variant="ghost" className="student-row" disabled={locked || student.ambiguous} onClick={() => choose(student)}>
          <span className="enrollment-student">
            <StudentLabel student={{ studentName: attendanceStudentName(student) }} />
            {student.ambiguous && <span className="sub"><Text>Connect to Ashbal to distinguish these students.</Text></span>}
          </span>
          {student.printCount > 0 && <span className="print-count">
            <Fingerprint aria-hidden="true" />
            <Text>{student.printCount === 1 ? "1 print" : `${student.printCount} prints`}</Text>
          </span>}
          {!manual && <ChevronRight className="directional" aria-hidden="true" />}
        </Button>
      </li>)}
    </ul>
  </section>;
}
