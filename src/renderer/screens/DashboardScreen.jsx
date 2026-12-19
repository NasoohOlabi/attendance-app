import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button, Card, PageHeading, Text } from "../ui.tsx";
import { runAction } from "../state.js";

export function useAshbalDashboard(courseId, context, revision) {
  const [site, setSite] = useState({ status: "loading", days: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!courseId) return;
    let active = true;
    let reading = false;
    async function refresh() {
      if (reading) return;
      reading = true;
      try {
        const result = await window.attendance.loadAshbalDashboard(courseId, context).catch(() => null);
        if (active) setSite((current) => result?.ok
          ? { status: "ready", days: result.days, todayCount: result.todayCount }
          : { status: "unavailable", days: current.days });
      } finally {
        reading = false;
      }
    }
    const initial = setTimeout(refresh, 100);
    const timer = setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearTimeout(initial);
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [courseId, context, attempt, revision]);

  function retry() {
    setSite((current) => ({ ...current, status: "loading" }));
    setAttempt((value) => value + 1);
  }
  return { ...site, retry };
}

export function DashboardScreen({ localDays = [], courseId, context, revision, onClose }) {
  const site = useAshbalDashboard(courseId, context, revision);

  const days = courseId ? site.days : localDays;
  const unavailable = courseId && site.status === "unavailable";
  const emptyLabel = courseId && site.status === "loading" ? "Loading attendance from Ashbal…"
    : unavailable ? "Could not load attendance from Ashbal." : "No attendance history yet.";
  const maximum = Math.max(1, ...days.map((day) => Number(day.count) || 0));
  return (
    <section id="dashboard-view" className="screen">
      <PageHeading title="Attendance trends" detail={courseId ? "Attendance from Ashbal" : "Recorded on this device"}
        action={<div className="actions">
          {courseId && <Button id="open-ashbal-reports" shortcut="O"
            onClick={() => runAction(() => window.attendance.openAshbalReports(courseId, context))}>
            <ExternalLink aria-hidden="true" /><Text>Reports in Ashbal</Text>
          </Button>}
          <Button id="dashboard-close" onClick={onClose}><Text>Back</Text></Button>
        </div>} />
      {unavailable && <div className="actions">
        {days.length > 0 && <p className="detail" role="status"><Text>Showing the last Ashbal totals.</Text></p>}
        <Button id="reload-ashbal-dashboard" shortcut="R" onClick={site.retry}><Text>Try again</Text></Button>
      </div>}
      <Card className="trend-frame">
        {days.length > 0 ? <div id="trend" className={days.length === 1 ? "trend trend-single" : "trend"}>
          {days.map((day, index) => <div className="trend-day" key={index}>
            <div className="trend-value">
              <strong dir="ltr">{day.count}</strong>
              {days.length > 1 && <div className="trend-bar" style={{ blockSize: Math.max(0, day.count / maximum * 85) + "%" }} />}
            </div>
            {days.length === 1 && <span><Text>Students present</Text></span>}
            <span className="trend-label" dir="auto">{day.label}</span>
          </div>)}
        </div> : <p id="trend-empty" className="empty" role="status"><Text>{emptyLabel}</Text></p>}
      </Card>
    </section>
  );
}
