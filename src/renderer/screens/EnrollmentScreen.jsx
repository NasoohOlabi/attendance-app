import { useLayoutEffect, useRef, useState } from "react";
import { Plus, RotateCw } from "lucide-react";
import { Button, Card, Input, PageHeading, SearchInput, Text } from "../ui.tsx";
import { runAction, useTranslation } from "../state.js";
import { SearchSection } from "./StudentResults.jsx";
import { discardScans, useRosterSearch } from "../controller.js";
import { scanImages } from "./AttendanceScreen.jsx";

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
  const [working, setWorking] = useState(false);
  const [revision, setRevision] = useState(0);
  const search = useRef(null);
  const { context, result, matches } = useRosterSearch(query, { enroll: true, revision });
  const first = matches?.enrolled[0] ?? matches?.remaining[0];
  const results = useRef(null);
  const images = scanImages(state);
  const locked = working || state.phase === "linking";
  const loading = !result || String(state.detail || "").startsWith("Loading");

  useLayoutEffect(() => search.current.focus(), []);
  useLayoutEffect(() => { if (results.current) results.current.scrollTop = 0; }, [query, context]);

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
    void enroll(async () => {
      const saved = await window.attendance.assign(student.key);
      if (saved?.ok) matches.select(student.studentId);
      return saved;
    });
  }

  return (
    <section id="pending" className="screen narrow-screen enrollment">
      <PageHeading title="New fingerprint" detail={state.detail || "Choose who this print belongs to."}
        action={state.creatingStudent
          ? <Button onClick={() => runAction(() => window.attendance.cancelStudentCreation())}><Text>Cancel Ashbal approval</Text></Button>
          : <Button id="discard-scans" shortcut="D" disabled={locked} onClick={discardScans}><Text>Cancel</Text></Button>} />
      <div className="enrollment-tools">
        {images.length > 0 && <Card id="prints-pending" className="sample-card">
          <h2><Text>Scanned finger</Text> <span className="count">{images.length}</span></h2>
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
          <SearchInput id="search" ref={search} value={query} disabled={locked} maxLength={120}
            onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => {
              if (event.key === "Enter" && !event.ctrlKey && !event.nativeEvent.isComposing && first && !first.ambiguous) choose(first);
            }} />
        </div>
      </div>
      <Card ref={results} className="results-card">
        {first ? <div id="list">
          <SearchSection title={result.courseRoster ? "Enrolled" : "With fingerprints"}
            students={matches.enrolled} locked={locked} choose={choose} />
          <SearchSection title={result.courseRoster ? "Not enrolled" : "Without fingerprints"}
            students={matches.remaining} locked={locked} choose={choose} />
        </div> : <p id="empty" className="empty" role="status">
          {t(loading ? "Searching students…" : result?.error || "No matching students")}
        </p>}
      </Card>
      {state.ashbal?.name && <NewStudentForm locked={locked} enroll={enroll} />}
    </section>
  );
}
