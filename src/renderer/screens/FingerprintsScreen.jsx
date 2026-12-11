import { Fingerprint } from "lucide-react";
import { useState } from "react";
import { Button, Card, PageHeading, SearchInput, StudentLabel, Text } from "../ui.jsx";
import { askConfirm, runAction, useTranslation } from "../state.js";
import { useStudentSearch } from "../controller.js";

const searchPrints = (query) => window.attendance.listPrints(query);

export function FingerprintsScreen({ detail }) {
  const t = useTranslation();
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [revision, setRevision] = useState(0);
  const result = useStudentSearch(searchPrints, query, 1, 0, revision);
  const students = Array.isArray(result) ? result : [];
  async function remove(key, name) {
    if (deleting) return;
    const accepted = await askConfirm({
      title: "Delete this student's fingerprints?",
      name,
      detail: "Remove this student's saved fingerprints from this computer.",
      confirmLabel: "Delete fingerprints",
    });
    if (!accepted) return;
    setDeleting(true);
    try {
      await runAction(() => window.attendance.deleteStudentPrints(key),
        "Close the app and open it again, then delete the fingerprints.");
      setRevision((value) => value + 1);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section id="prints" className="screen narrow-screen">
      <PageHeading title="Fingerprints" detail={detail || "Remove one student's fingerprints from this computer."} />
      <label className="field" htmlFor="prints-search"><Text>Search students</Text>
        <SearchInput id="prints-search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <Card className="results-card">
        {students.length > 0 ? <ul id="prints-list" className="student-list">
          {students.map((student) => {
            const studentName = student.studentName === student.studentId ? "" : student.studentName;
            const name = student.key.startsWith("file:")
              ? t("Unlinked fingerprint")
              : studentName || t("Student");
            return <li key={student.key} className="student-row">
              <StudentLabel student={{ studentName: name }} count={Number(student.count) || 0} showId={false} />
              <Button variant="danger" disabled={deleting} onClick={() => remove(student.key, name)}><Text>Delete</Text></Button>
            </li>;
          })}
        </ul> : <div className="empty-state" role="status">
          <Fingerprint aria-hidden="true" />
          <p id="prints-empty">{t(!result ? "Searching students…" : result.error ||
            (query.trim() ? "No matching students" : "No fingerprints stored"))}</p>
        </div>}
      </Card>
    </section>
  );
}
