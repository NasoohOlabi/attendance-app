import { For } from "solid-js";
import { Button } from "../ui.jsx";
import { attendanceState, t } from "../state.js";

export function DashboardScreen() {
  const days = () => attendanceState().dashboard || [];
  const maximum = () => Math.max(1, ...days().map((day) => Number(day.count) || 0));
  return (
    <section id="dashboard-view" hidden>
      <div class="dashboard-head">
        <div class="dashboard-title">
          <p class="kicker" data-i18n="Attendance trends">Attendance trends</p>
          <h1 data-i18n="Recorded on this device">Recorded on this device</h1>
        </div>
        <Button id="dashboard-close" class="secondary" type="button" data-i18n="Back">Back</Button>
      </div>
      <div class="trend-frame">
        <div id="trend" class="trend">
          <For each={days()}>{(day) => (
            <div class="trend-day">
              <div class="trend-bar" style={{ height: Math.max(4, day.count / maximum() * 100) + "%" }}
                title={day.label + ": " + day.count} />
              <strong dir="ltr">{day.count}</strong>
              <span dir="auto">{day.label}</span>
            </div>
          )}</For>
        </div>
        <p id="trend-empty" class="detail" hidden={days().length > 0}>{t("No attendance history yet.")}</p>
      </div>
    </section>
  );
}
