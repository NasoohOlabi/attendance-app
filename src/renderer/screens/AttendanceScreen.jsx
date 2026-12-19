import { Check } from "lucide-react";
import { Fragment, useCallback, useRef, useState } from "react";
import { FingerCue } from "./FingerCue.tsx";
import { ScanTrace, Today } from "./AttendancePanels.jsx";
import { Button, Card, SearchInput, Text } from "../ui.tsx";
import { askConfirm, runAction, useTranslation } from "../state.js";
import { attendanceStudentName } from "../../student-search.mjs";
import { discardScans, useShortcutKeys, useRosterSearch } from "../controller.js";
import { SearchSection } from "./StudentResults.jsx";
import { matchTime } from "../view.ts";

const pageSize = 15;
const studentProfileNotices = {
  resolving: "Waiting to sync with Ashbal",
  loading: "Loading student details…",
  unlinked: "Link this fingerprint in Fingerprints",
  unavailable: "Student details are unavailable.",
};
const studentProfileFields = [
  ["fatherName", "Father's name"], ["group", "Group"], ["teacherName", "Teacher"], ["birthYear", "Birth year"],
];

export function scanImages(state) {
  const images = Array.isArray(state.scanImages) ? state.scanImages.filter(Boolean) : [];
  return images.length ? images : state.scanImage ? [state.scanImage] : [];
}

function MatchedStudentProfile({ profile, status }) {
  if (!profile) {
    const notice = studentProfileNotices[status];
    return notice && <p className="detail" role="status"><Text>{notice}</Text></p>;
  }
  return <dl className="profile-fields" id="matched-student-profile">
    <dt><Text>WhatsApp number</Text></dt>
    <dd id="matched-student-phone">{profile.phone ? <bdi dir="ltr">{profile.phone}</bdi> : <Text>No phone number in Ashbal</Text>}</dd>
    {studentProfileFields.filter(([key]) => profile[key]).map(([key, label]) => <Fragment key={key}>
      <dt><Text>{label}</Text></dt>
      <dd dir="auto">{profile[key]}</dd>
    </Fragment>)}
  </dl>;
}

export function AttendanceScreen({ state, coursePicker }) {
  const t = useTranslation();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const input = useRef(null);
  const { context, result, matches } = useRosterSearch(query, { open });
  const total = matches ? matches.enrolled.length + matches.remaining.length : 0;
  const currentPage = Math.min(page, Math.max(1, Math.ceil(total / pageSize)));
  const start = (currentPage - 1) * pageSize;
  const end = start + pageSize;
  const cancelManual = useCallback(() => {
    if (!open) return false;
    setOpen(false);
    setQuery("");
    setPage(1);
    return true;
  }, [open]);
  useShortcutKeys("ready", cancelManual);

  function search(value) {
    setQuery(value);
    setPage(1);
    setOpen(true);
  }

  async function confirmManual(student) {
    if (await askConfirm({
      title: "Student details",
      name: attendanceStudentName(student) || t("Student"),
      canConfirm: Boolean(student.studentId),
      confirmLabel: "Mark present",
      tone: "primary",
    })) {
      cancelManual();
      const saved = await runAction(() => window.attendance.markPresent(student.studentId, context));
      if (saved?.ok) matches.select(student.studentId);
    }
  }

  function section(students, title, offset = 0) {
    const rows = students.slice(Math.max(0, start - offset), Math.max(0, end - offset));
    return <SearchSection manual title={result.courseRoster && title} students={rows}
      count={students.length} choose={confirmManual} />;
  }

  const images = scanImages(state);
  const match = state.lastMatch;
  const when = match && matchTime(match.at);
  const details = match && <Card as="article" id="last">
    <h2><Text>Student details</Text></h2>
    <strong id="last-name" dir="auto">{match.ashbalStudentId ?
      <button type="button" className="student-site-link" title={t("Open student information in Ashbal")}
        onClick={() => runAction(() => window.attendance.openAshbalStudent(match.ashbalStudentId, state.ashbal?.attendanceContext))}>
        {match.studentName || t("Student")}
      </button> : match.studentName || t("Student")}</strong>
    {when && <p id="last-meta" className="detail"><bdi dir="ltr">{when}</bdi></p>}
    <MatchedStudentProfile profile={match.profile} status={match.profileStatus} />
  </Card>;
  return (
    <section id="ready" className="screen attendance-screen">
      <div className="page-heading">
        <h1><Text>Attendance</Text></h1>
        <p id="detail" className="detail" role="status">{t(state.detail || "Listening")}</p>
        {coursePicker}
      </div>
      <div className="attendance-grid">
        <div className="scanner-column">
          <Card className="scanner-card">
            <FingerCue trace={state.trace} feedback={state.scanFeedback} />
            {images.length > 0 && <div id="prints-ready" className="prints">
              {images.map((url) => <span className="scan-sample" key={url}>
                <img className="finger" src={url} alt={t("Scanned finger")}
                  id={images.length === 1 ? "finger-ready" : undefined} />
                {state.enroll && <Check aria-hidden="true" />}
              </span>)}
            </div>}
            {state.enroll && <div id="enroll-actions" className="actions">
              <Button id="enroll-done" shortcut="Enter" variant="primary" onClick={() => runAction(() => window.attendance.finishEnroll())}>
                {t(`Done · ${state.enroll.count} scan${state.enroll.count === 1 ? "" : "s"}`)}
              </Button>
              <Button id="enroll-cancel" shortcut="D" onClick={discardScans}><Text>Cancel</Text></Button>
            </div>}
          </Card>
          {open && details}
          <ScanTrace trace={state.trace} />
        </div>
        <Card className="manual-search">
          <form onSubmit={(event) => {
            event.preventDefault();
            input.current.focus();
            search(query);
          }}>
            <div className="panel-heading">
              <label htmlFor="manual-search"><Text>Search students</Text></label>
              <small><Text>Manual check-in</Text></small>
            </div>
            <div className="manual-search-controls">
              <SearchInput ref={input} id="manual-search" maxLength={120} value={query} onChange={(event) => search(event.target.value)} />
              <Button id="mark-manual" type="submit" variant="primary"><Text>Search</Text></Button>
            </div>
          </form>
          {!open && details}
          {open && <div id="manual-pick">
            {total > 0 && !result.error ? <div id="manual-list" key={`${page}:${query}`}>
              {section(matches.enrolled, "Enrolled")}
              {section(matches.remaining, "Not enrolled", matches.enrolled.length)}
            </div> : <p id="manual-empty" className="empty" role="status">
              {t(result ? result.error || "No matching students" : "Searching students…")}
            </p>}
            {total > pageSize && <div id="roster-actions" className="actions">
              <Button id="roster-prev" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                <Text>Previous</Text>
              </Button>
              <bdi dir="ltr">{start + 1}–{Math.min(end, total)} / {total}</bdi>
              <Button id="roster-next" disabled={end >= total} onClick={() => setPage(currentPage + 1)}>
                <Text>Next</Text>
              </Button>
            </div>}
          </div>}
        </Card>
        <Today key={state.ashbal?.attendanceContext} names={state.present} context={state.ashbal?.attendanceContext}
          courseId={state.ashbal?.courseId} revision={state.syncRevision} undoIssue={state.ashbalUndoIssue} />
      </div>
    </section>
  );
}
