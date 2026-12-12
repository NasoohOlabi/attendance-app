import { Fingerprint, Images } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, Card, PageHeading, SearchInput, StudentLabel, Text } from "../ui.tsx";
import { askConfirm, runAction, useTranslation } from "../state.js";
import { useRosterSearch, useStudentSearch } from "../controller.js";
import { attendanceStudentName } from "../../student-search.mjs";
import { SearchSection } from "./StudentResults.jsx";

const searchPrints = (query) => window.attendance.listPrints(query, document.documentElement.lang);

function FingerprintPhoto({ url, alt = "", lazy = false }) {
  return <span className="print-photo" aria-hidden={lazy || undefined}>
    <Fingerprint aria-hidden="true" />
    {url && <img src={url} alt={alt} loading={lazy ? "lazy" : undefined}
      onError={(event) => { event.currentTarget.hidden = true; }} />}
  </span>;
}

function PrintGallery({ student, onClose }) {
  const dialog = useRef(null);
  const t = useTranslation();
  useLayoutEffect(() => { dialog.current.showModal(); }, []);
  return <dialog ref={dialog} className="print-gallery" aria-labelledby="print-gallery-title" onClose={onClose}>
    <header>
      <h2 id="print-gallery-title" dir="auto">{student.name}</h2>
      <form method="dialog"><Button type="submit"><Text>Close</Text></Button></form>
    </header>
    <div className="print-gallery-images">
      {student.photos.map((url) => <FingerprintPhoto key={url} url={url} alt={t("Scanned finger")} />)}
    </div>
  </dialog>;
}

function LinkFingerprint({ student, onClose }) {
  const [query, setQuery] = useState(student.studentName);
  const { result, matches, context } = useRosterSearch(query);

  async function link(match) {
    if (!await askConfirm({
      title: "Link this fingerprint to Ashbal?",
      name: attendanceStudentName(match),
      detail: "Future check-ins for this fingerprint will use the selected Ashbal student.",
      confirmLabel: "Link fingerprint",
      tone: "primary",
    })) return;
    const saved = await runAction(() => window.attendance.linkPrintToAshbal(student.key, match.studentId, context));
    if (saved?.ok) {
      matches.select(match.studentId);
      onClose();
    }
  }

  return <Card className="results-card">
    <h2 dir="auto">{student.name}</h2>
    <div className="field">
      <label htmlFor="print-link-search"><Text>Search students</Text></label>
      <div className="file-row">
        <SearchInput id="print-link-search" value={query} maxLength={120} autoFocus
          onChange={(event) => setQuery(event.target.value)} />
        <Button onClick={onClose}><Text>Cancel</Text></Button>
      </div>
    </div>
    {result?.courseRoster && (matches.enrolled.length || matches.remaining.length) ? <>
      <SearchSection title="Enrolled" students={matches.enrolled} choose={link} />
      <SearchSection title="Not enrolled" students={matches.remaining} choose={link} />
    </> : <p className="empty" role="status"><Text>{!result ? "Searching students…" :
      result.courseRoster ? "No matching students" : "Connect to Ashbal to load the course roster."}</Text></p>}
  </Card>;
}

export function FingerprintsScreen({ detail, canLink }) {
  const t = useTranslation();
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [revision, setRevision] = useState(0);
  const [linking, setLinking] = useState(null);
  const [gallery, setGallery] = useState(null);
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
      <PageHeading title="Fingerprints" detail={detail || "Browse the fingerprints saved on this computer."} />
      {gallery && <PrintGallery student={gallery} onClose={() => setGallery(null)} />}
      {linking ? <LinkFingerprint student={linking} onClose={() => {
        setLinking(null);
        setRevision((value) => value + 1);
      }} /> : <>
      <label className="field" htmlFor="prints-search"><Text>Search students</Text>
        <SearchInput id="prints-search" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <Card className="results-card">
        {students.length > 0 ? <ul id="prints-list" className="student-list">
          {students.map((student) => {
            const name = student.key.startsWith("file:")
              ? t("Unlinked fingerprint")
              : student.studentName || t("Student");
            const photo = student.photos?.[0];
            return <li key={student.key} className="student-row print-row">
              <div className="print-student">
                {photo ? <button type="button" className="print-preview" title={t("View fingerprint photos")}
                  aria-label={`${t("View fingerprint photos")} · ${name}`}
                  onClick={() => setGallery({ ...student, name })}>
                  <FingerprintPhoto url={photo} lazy />
                  <Images className="print-preview-icon" aria-hidden="true" />
                </button> : <span className="print-preview" title={t("No fingerprint photo saved")}>
                  <FingerprintPhoto lazy />
                </span>}
                <StudentLabel student={{ studentName: name }} count={Number(student.count) || 0} />
              </div>
              <div className="actions">
                {canLink && student.canLink && <Button disabled={deleting} onClick={() => setLinking({ ...student, name })}>
                  <Text>{student.linked ? "Change Ashbal link" : "Link to Ashbal"}</Text>
                </Button>}
                <Button variant="danger" disabled={deleting} onClick={() => remove(student.key, name)}><Text>Delete</Text></Button>
              </div>
            </li>;
          })}
        </ul> : <div className="empty-state" role="status">
          <Fingerprint aria-hidden="true" />
          <p id="prints-empty">{t(!result ? "Searching students…" : result.error ||
            (query.trim() ? "No matching students" : "No fingerprints stored"))}</p>
        </div>}
      </Card>
      </>}
    </section>
  );
}
