import { Check } from "lucide-react";
import { Fragment, useCallback, useRef, useState } from "react";
import { FingerCue } from "./FingerCue.tsx";
import { ScanTrace, Today } from "./AttendancePanels.jsx";
import { Button, Card, SearchInput, StudentLabel, Text } from "../ui.tsx";
import { askConfirm, runAction, useTranslation } from "../state.js";
import { discardScans, useShortcutKeys, useStudentSearch } from "../controller.js";
import { matchTime } from "../view.ts";

const roster = (query, page) => window.attendance.studentRoster({ query, page, language: document.documentElement.lang });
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

export function AttendanceScreen({ state }) {
  const t = useTranslation();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [delay, setDelay] = useState(0);
  const [request, setRequest] = useState(0);
  const input = useRef(null);
  const result = useStudentSearch(roster, open ? query : null, page, delay, request);
  const cancelManual = useCallback(() => {
    if (!open) return false;
    setOpen(false);
    setQuery("");
    setPage(1);
    return true;
  }, [open]);
  useShortcutKeys("ready", cancelManual);

  function search(value, wait) {
    setQuery(value);
    setDelay(wait);
    setPage(1);
    setRequest((current) => current + 1);
    setOpen(true);
  }

  async function confirmManual(student) {
    if (await askConfirm({
      title: "Student details",
      name: student.studentName || t("Student"),
      canConfirm: Boolean(student.studentId),
      confirmLabel: "Mark present",
      tone: "primary",
    })) {
      cancelManual();
      await runAction(() => window.attendance.markPresent(student.studentId, state.ashbal?.attendanceContext));
    }
  }

  const images = scanImages(state);
  const match = state.lastMatch;
  const when = match && matchTime(match.at);
  return (
    <section id="ready" className="screen attendance-screen">
      <div className="page-heading"><div>
        <h1><Text>Attendance</Text></h1>
        <p id="detail" className="detail" role="status">{t(state.detail || "Listening")}</p>
      </div></div>
      <div className="attendance-grid">
        <div className="cue">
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
              <Button id="enroll-cancel" onClick={discardScans}><Text>Cancel</Text></Button>
            </div>}
          </Card>
          <Card className="manual-search">
            <form onSubmit={(event) => {
              event.preventDefault();
              input.current.focus();
              search(query, 0);
            }}>
              <label htmlFor="manual-search"><Text>Mark without a finger</Text></label>
              <div className="manual-search-controls">
                <SearchInput ref={input} id="manual-search" value={query} onChange={(event) => search(event.target.value, 350)} />
                <Button id="mark-manual" type="submit"><Text>Search</Text></Button>
              </div>
            </form>
            {open && <div id="manual-pick">
              {result?.students?.length && !result.error ? <ul id="manual-list" className="student-list">
                {result.students.map((student) => <li key={student.key || student.studentId}>
                  <Button variant="ghost" className="student-row" onClick={() => confirmManual(student)}>
                    <StudentLabel student={student} />
                  </Button>
                </li>)}
              </ul> : <p id="manual-empty" className="empty" role="status">
                {t(result ? result.error || "No matching students" : "Searching students…")}
              </p>}
              <div id="roster-actions" className="actions">
                <Button id="roster-prev" disabled={!result || page <= 1} onClick={() => { setDelay(0); setPage(page - 1); }}>
                  <Text>Previous</Text>
                </Button>
                <Button id="roster-next" disabled={!result?.hasNext} onClick={() => { setDelay(0); setPage(page + 1); }}>
                  <Text>Next</Text>
                </Button>
              </div>
            </div>}
          </Card>
        </div>
        <div className="result">
          {match && <Card as="article" id="last">
            <h2><Text>Student details</Text></h2>
            <strong id="last-name" dir="auto">{match.ashbalStudentId ?
              <button type="button" className="student-site-link" title={t("Open student information in Ashbal")}
                onClick={() => runAction(() => window.attendance.openAshbalStudent(match.ashbalStudentId, state.ashbal?.attendanceContext))}>
                {match.studentName || t("Student")}
              </button> : match.studentName || t("Student")}</strong>
            {when && <p id="last-meta" className="detail"><bdi dir="ltr">{when}</bdi></p>}
            <MatchedStudentProfile profile={match.profile} status={match.profileStatus} />
          </Card>}
          <ScanTrace trace={state.trace} />
        </div>
        <Today names={state.present} context={state.ashbal?.attendanceContext} undoIssue={state.ashbalUndoIssue} />
      </div>
    </section>
  );
}
