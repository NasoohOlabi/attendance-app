import { useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, Plus, RotateCw, Search } from "lucide-react";
import { Button, Card, Input, PageHeading, SearchInput, StudentLabel, Text } from "../ui.tsx";
import { runAction, useTranslation } from "../state.js";
import { discardScans, useStudentSearch } from "../controller.js";
import { scanImages } from "./AttendanceScreen.jsx";

const searchStudents = (query) => window.attendance.filter(query);

function NewStudentForm({ locked, enroll }) {
  const t = useTranslation();
  const [teachers, setTeachers] = useState(null);
  return <details id="new-student" className="card">
    <summary><Text>Add a student in Ashbal</Text></summary>
    <form id="new-student-form" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void enroll(() => window.attendance.enrollNewStudent({
        ...Object.fromEntries(data),
        active: data.has("active"),
      }));
    }}>
      <fieldset className="new-student-fields" disabled={locked}>
        <label className="field"><Text>First name</Text><Input name="firstName" required maxLength={200} dir="auto" /></label>
        <label className="field"><Text>Last name</Text><Input name="lastName" required maxLength={200} dir="auto" /></label>
        <label className="field"><Text>Father's name</Text><Input name="fatherName" maxLength={200} dir="auto" /></label>
        <label className="field"><Text>Birth year</Text><Input name="birthYear" inputMode="numeric" maxLength={4} dir="ltr" /></label>
        <label className="field"><Text>WhatsApp number</Text><Input name="whatsapp" type="tel" maxLength={40} dir="ltr" /></label>
        <label className="field"><Text>Location</Text><Input name="location" maxLength={200} dir="auto" /></label>
        <div className="field">
          <label htmlFor="student-teacher"><Text>Teacher</Text></label>
          <div className="file-row">
            <select id="student-teacher" name="teacherId" className="input" disabled={!teachers?.length}>
              <option value="">{t("Unassigned")}</option>
              {teachers?.map(({ id, name }) => <option key={id} value={id} dir="auto">{name}</option>)}
            </select>
            {!teachers && <Button onClick={() => enroll(async () => {
              const result = await window.attendance.loadEnrollmentTeachers();
              if (result.ok) setTeachers(result.teachers);
              return result;
            })}><Text>Load teachers</Text></Button>}
          </div>
          {teachers?.length === 0 && <span className="detail"><Text>No teachers available.</Text></span>}
        </div>
        <label className="new-student-active"><input name="active" type="checkbox" defaultChecked /><Text>Active</Text></label>
      </fieldset>
      <Button variant="primary" type="submit" disabled={locked}><Text>Save student and fingerprint</Text></Button>
    </form>
  </details>;
}

export function EnrollmentScreen({ state }) {
  const t = useTranslation();
  const [query, setQuery] = useState("");
  const [delay, setDelay] = useState(0);
  const [working, setWorking] = useState(false);
  const [revision, setRevision] = useState(0);
  const [ashbalResults, setAshbalResults] = useState(null);
  const search = useRef(null);
  const result = useStudentSearch(searchStudents, query, 1, delay, state.detail + revision);
  const deviceStudents = Array.isArray(result) ? result : result?.students ?? [];
  const deviceIds = new Set(deviceStudents.map((student) => student.studentId));
  const students = result && ashbalResults
    ? [...deviceStudents, ...ashbalResults.filter((student) => !deviceIds.has(student.studentId))]
    : deviceStudents;
  const images = scanImages(state);
  const locked = working || state.phase === "linking";
  const loading = !result || String(state.detail || "").startsWith("Loading");

  useLayoutEffect(() => search.current.focus(), []);

  async function enroll(action) {
    if (locked) return;
    setWorking(true);
    try {
      await runAction(action);
      setRevision((value) => value + 1);
    } finally {
      setWorking(false);
    }
  }

  function choose(student) {
    void enroll(() => window.attendance.assign(student.key));
  }

  function searchAshbal() {
    void enroll(async () => {
      const response = await window.attendance.searchAshbalStudents(query);
      if (response.ok) setAshbalResults(response.students);
      return response;
    });
  }

  return (
    <section id="pending" className="screen narrow-screen enrollment">
      <PageHeading title="New fingerprint" detail={state.detail || "Choose who this print belongs to."}
        action={state.creatingStudent
          ? <Button onClick={() => runAction(() => window.attendance.cancelStudentCreation())}><Text>Cancel Ashbal approval</Text></Button>
          : <Button id="discard-scans" disabled={locked} onClick={discardScans}><Text>Cancel</Text></Button>} />
      <div className="enrollment-tools">
        {images.length > 0 && <Card id="prints-pending" className="sample-card">
          <h2><Text>Scanned finger</Text></h2>
          <div className="sample-images">
            {images.map((url, index) => <img key={index} className="finger" src={url} alt={t("Scanned finger")} />)}
          </div>
          <div className="actions">
            <Button id="rescan" disabled={locked} onClick={() => enroll(() => window.attendance.rescan())}>
              <RotateCw aria-hidden="true" /><Text>Rescan</Text>
            </Button>
            <Button id="more-scans" shortcut="M" disabled={locked} onClick={() => enroll(() => window.attendance.addMoreScans())}>
              <Plus aria-hidden="true" /><Text>Add more scans</Text>
            </Button>
          </div>
        </Card>}
        <div className="field">
          <label htmlFor="search"><Text>Search students</Text></label>
          <div className="file-row">
            <SearchInput id="search" ref={search} value={query} disabled={locked} maxLength={120} onChange={(event) => {
              setAshbalResults(null);
              setDelay(350);
              setQuery(event.target.value);
            }} onKeyDown={(event) => {
              if (event.key === "Enter" && !event.ctrlKey && !event.nativeEvent.isComposing && students[0]) choose(students[0]);
            }} />
            {state.ashbal?.name && <Button shortcut="G" disabled={locked || query.trim().length < 2} onClick={searchAshbal}>
              <Search aria-hidden="true" /><Text>Search Ashbal</Text>
            </Button>}
          </div>
        </div>
        {state.ashbal?.name && <NewStudentForm locked={locked} enroll={enroll} />}
      </div>
      <Card className="results-card">
        {students.length > 0 ? <ul id="list" className="student-list">
          {students.map((student) => <li key={student.key}>
            <Button variant="ghost" className="student-row" disabled={locked}
              onClick={() => choose(student)}>
              <span className="enrollment-student">
                <StudentLabel student={student} count={Number(student.printCount) || 0} />
                {student.nameQualifier && <span className="sub" dir="auto">{student.nameQualifier}</span>}
              </span>
              <ChevronRight className="directional" aria-hidden="true" />
            </Button>
          </li>)}
        </ul> : <p id="empty" className="empty" role="status">
          {t(loading ? "Searching students…" : ashbalResults ? "No matching students in Ashbal" : result?.error || "No matching students")}
        </p>}
      </Card>
    </section>
  );
}
