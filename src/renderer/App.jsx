import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { X } from "lucide-react";
import { ConfirmationDialog } from "./ConfirmationDialog.jsx";
import { Button, Card, Text } from "./ui.jsx";
import { Navigation } from "./screens/Navigation.jsx";
import { AttendanceScreen } from "./screens/AttendanceScreen.jsx";
import { DashboardScreen } from "./screens/DashboardScreen.jsx";
import { EnrollmentScreen } from "./screens/EnrollmentScreen.jsx";
import { FingerprintsScreen } from "./screens/FingerprintsScreen.jsx";
import { SettingsScreen } from "./screens/SettingsScreen.jsx";
import { connectAttendance, runAction, useAppState, useTranslation } from "./state.js";
import { useShortcutKeys } from "./controller.js";
import { screenForPhase } from "./view.js";
import "./fonts.css";
import "./style.css";

const updateLabels = {
  idle: "Check for updates", checking: "Checking for updates…", available: "Download update",
  "up-to-date": "Up to date", downloaded: "Restart to update", error: "Update unavailable",
  downloading: "Downloading update…",
};

function App() {
  const { attendance: state, lang, font, error, confirmation } = useAppState();
  const t = useTranslation();
  const [dashboard, setDashboard] = useState(false);
  const [dismissedUpdate, setDismissedUpdate] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [selectingCourse, setSelectingCourse] = useState(false);
  const progress = useRef(null);
  const mode = screenForPhase(state.phase);
  const screen = dashboard && mode === "ready" ? "dashboard" : mode;
  const testing = Boolean(state.testMode);
  const update = !testing && state.update?.enabled ? state.update : null;
  const status = update?.status || "idle";
  const percent = Math.max(0, Math.min(100, Number(update?.progress) || 0));
  const label = t(updateLabels[status] || updateLabels.idle) + (status === "downloading" ? ` ${percent}%` : "");
  const updateBusy = updating || status === "checking" || status === "downloading";
  const updateKey = update && JSON.stringify([status, update.version, update.error]);
  const showUpdate = update && updateKey !== dismissedUpdate &&
    ["available", "downloading", "downloaded", "error"].includes(status);

  useLayoutEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.documentElement.dataset.font = font;
  }, [lang, font]);

  useShortcutKeys(screen === "ready" ? null : screen);

  async function navigate(target) {
    setDashboard(target === "dashboard");
    const leaving = target === "ready" || target === "dashboard";
    if (leaving && mode === "config" && state.canCloseSettings) {
      await runAction(() => window.attendance.closeSettings());
    } else if (leaving && mode === "prints") {
      await runAction(() => window.attendance.closePrints());
    } else if (target === "config" && mode !== "config") {
      await runAction(() => window.attendance.openSettings());
    } else if (target === "prints" && mode !== "prints") {
      await runAction(() => window.attendance.openPrints());
    }
  }

  async function updateAction() {
    if (updateBusy) return;
    setUpdating(true);
    setDismissedUpdate(null);
    try { await runAction(() => window.attendance.updateAction(), "Update check failed."); }
    finally { setUpdating(false); }
  }

  async function changeTestMode(enabled) {
    if (switching) return;
    setSwitching(true);
    progress.current.showModal();
    try {
      setDashboard(false);
      await runAction(() => window.attendance.setTestMode(enabled), "Could not change test mode.");
    } finally {
      progress.current.close();
      setSwitching(false);
    }
  }

  const message = error || state.error;
  const courses = state.ashbal?.courses || [];
  return (<>
    <div className="app">
      <Navigation screen={screen} linking={state.phase === "linking"} onNavigate={navigate}
        dashboardDisabled={mode === "pending" || (mode === "config" && !state.canCloseSettings)}
        update={update && { label, busy: updateBusy, error: update.error }} onUpdate={updateAction} />
      <main className="workspace">
        {testing && <div id="test-mode-indicator" role="status"><Text>Test mode · Attendance stays on this device</Text></div>}
        {message && <p id="error" role="alert">{t(message)}</p>}
        {courses.length > 0 && (screen === "ready" || screen === "dashboard") &&
          <div className="course-picker">
            <label htmlFor="ashbal-course"><Text>Course</Text></label>
            <select id="ashbal-course" className="input" value={state.ashbal.courseId} disabled={selectingCourse || Boolean(state.enroll)}
              onChange={async (event) => {
                const id = event.target.value;
                setSelectingCourse(true);
                try { await runAction(() => window.attendance.selectAshbalCourse(id), "Could not save the selected course."); }
                finally { setSelectingCourse(false); }
              }}>
              <option value="">{t("Local attendance")}</option>
              {courses.map(({ id, name }) => <option key={id} dir="auto" value={id}>{name}</option>)}
            </select>
          </div>}
        {screen === "ready" && <AttendanceScreen state={state} key={testing} />}
        {screen === "dashboard" && <DashboardScreen days={state.dashboard} onClose={() => setDashboard(false)} />}
        {screen === "pending" && <EnrollmentScreen state={state} key={testing} />}
        {screen === "prints" && <FingerprintsScreen detail={state.detail} key={testing} />}
        {screen === "config" && <SettingsScreen state={state} lang={lang} font={font}
          switching={switching} onTestMode={changeTestMode} />}
      </main>
    </div>
    <dialog id="test-mode-progress" ref={progress} aria-labelledby="test-mode-progress-label" onCancel={(event) => event.preventDefault()}>
      <p id="test-mode-progress-label"><Text>Changing test mode. Wait for the scanner to finish.</Text></p>
    </dialog>
    {showUpdate && <Card id="update-dialog" className="update-dialog" role="dialog" aria-labelledby="update-dialog-title"
      onKeyDown={(event) => { if (event.key === "Escape") setDismissedUpdate(updateKey); }}>
      <div className="panel-heading">
        <h2 id="update-dialog-title"><Text>Software update</Text></h2>
        <Button id="update-dialog-close" variant="ghost" aria-label={t("Close")} onClick={() => setDismissedUpdate(updateKey)}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <p id="update-dialog-detail" className="detail" role="status">{update.error || label}</p>
      {["downloading", "downloaded"].includes(status) && <progress id="update-progress" max="100" value={percent} />}
      {status !== "downloading" && <div className="actions">
        <Button id="update-dialog-action" variant="primary" onClick={updateAction} disabled={updateBusy}>
          {t(status === "error" ? "Try again" : updateLabels[status])}
        </Button>
      </div>}
    </Card>}
    <ConfirmationDialog request={confirmation} />
  </>);
}

createRoot(document.getElementById("app")).render(<App />);
connectAttendance();
