import { Check, Circle, CircleAlert, Fingerprint, Image, Radio, RotateCw } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button, Card, Text } from "../ui.tsx";
import { askConfirm, runAction, useTranslation } from "../state.js";
import { presentTrace } from "../view.ts";
import { useAshbalDashboard } from "./DashboardScreen.jsx";

const icons = {
  wait: Fingerprint, down: Fingerprint, listen: Radio, again: RotateCw, retry: RotateCw,
  ready: Check, saved: Check, picture: Image, match: Check, trouble: CircleAlert,
};
const syncLabels = {
  resolving: "Waiting to sync with Ashbal",
  review: "Link this fingerprint in Fingerprints",
  pending: "Waiting to sync with Ashbal",
  unlinked: "Link this fingerprint in Fingerprints",
  problem: "Ashbal did not accept this mark",
  rejected: "Ashbal did not accept this mark",
  ineligible: "Check course enrollment in Ashbal",
};

async function undo(person, context) {
  const accepted = await askConfirm({
    title: "Remove from today?",
    name: person.name,
    detail: "Remove this student from today's attendance.",
    confirmLabel: "Remove",
  });
  if (accepted) await runAction(() => window.attendance.undoAttendance({
    studentId: person.studentId, rowNumber: Number(person.rowNumber) || 0, logRow: Number(person.logRow) || 0, context,
  }), "Close the app and open it again, then undo.");
}

export function Today({ names, context, courseId, revision, undoIssue }) {
  const t = useTranslation();
  const site = useAshbalDashboard(courseId, context, revision);
  const people = (Array.isArray(names) ? names : [])
    .map((item) => typeof item === "string" ? { name: item, studentId: "" } : item)
    .filter((item) => item?.name || item?.studentId)
    .reverse();
  const list = useRef(null);
  const outstanding = people.filter(person => syncLabels[person.ashbalSync]).length;
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [people[0]?.studentId]);

  return (
    <Card as="aside" id="today" className="today" aria-label={t("Here today")}>
      <div className="panel-heading">
        <h2 data-hint={people.length > 1 ? "T" : undefined}><Text>Today</Text></h2>
        {courseId && <span className="today-total"><Text>Ashbal</Text>
          <strong className="count" id="ashbal-today-count" dir="ltr">{site.todayCount ?? "–"}</strong>
        </span>}
      </div>
      <div className="panel-heading today-local">
        <Text>On this device</Text>
        <strong id="today-count" dir="ltr">{Array.isArray(names) ? people.length : "–"}</strong>
      </div>
      {courseId && site.status === "unavailable" && <p className="detail"><Text>Ashbal total unavailable</Text></p>}
      {outstanding > 0 && <div className="panel-heading today-outstanding" role="status">
        <Text>Not synced</Text><strong dir="ltr">{outstanding}</strong>
      </div>}
      {undoIssue && <p className="detail" role="status"><Text>Ashbal did not accept an undo.</Text></p>}
      {people.length === 0 ? <p id="today-empty" className="empty">
        {t(Array.isArray(names) ? "No one yet" : "Loading attendance")}
      </p> : <ol ref={list} id="today-list" className="today-list" aria-keyshortcuts={people.length > 1 ? "Control+T" : undefined}>
        {people.map((person, index) => (
          <li key={person.studentId || person.rowNumber || index}>
            <span className="today-name"><bdi dir="auto">{person.name || t("Student")}</bdi></span>
            <span className="today-time" dir="ltr">{person.time}</span>
            {syncLabels[person.ashbalSync] &&
              <span className="today-sync detail">{t(syncLabels[person.ashbalSync])}</span>}
            <Button variant="ghost" className="today-undo" shortcut={index === 0 ? "Z" : undefined}
              onClick={() => undo(person, context)}><Text>Undo</Text></Button>
          </li>
        ))}
      </ol>}
    </Card>
  );
}

export function ScanTrace({ trace }) {
  const t = useTranslation();
  const steps = presentTrace(trace);
  return (
    <Card className="trace-card">
      <h2><Text>Scan activity</Text></h2>
      {steps.length === 0 ? <p className="empty"><Text>Listening</Text></p> : <ol id="trace" className="log">
        {steps.map((step, index) => {
          const Icon = icons[step.tone] || Circle;
          return <li key={index} className={`log-${step.tone}${step.live ? " log-now" : ""}`}>
            <span className="log-icon"><Icon aria-hidden="true" /></span>
            <span className="log-title">
              {step.tone === "match" && step.title.startsWith("Matched ")
                ? <>{t("Matched")} <bdi>{step.title.slice("Matched ".length)}</bdi></>
                : t(step.title)}
            </span>
            {step.meta && <span className="log-meta" dir="ltr">{step.meta}</span>}
          </li>;
        })}
      </ol>}
    </Card>
  );
}
