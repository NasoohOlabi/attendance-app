import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ExternalLink, Server, ServerOff, X } from "lucide-react";
import { ConfirmationDialog } from "./ConfirmationDialog.jsx";
import { Button, Card, Text } from "./ui.tsx";
import { Navigation } from "./screens/Navigation.tsx";
import { AttendanceScreen } from "./screens/AttendanceScreen.jsx";
import { DashboardScreen } from "./screens/DashboardScreen.jsx";
import { EnrollmentScreen } from "./screens/EnrollmentScreen.jsx";
import { FingerprintsScreen } from "./screens/FingerprintsScreen.jsx";
import { SettingsScreen } from "./screens/SettingsScreen.jsx";
import { connectAttendance, runAction, TranslationContext, useAppState } from "./state.js";
import { translate } from "./i18n.ts";
import { useShortcutKeys } from "./controller.js";
import { screenForPhase } from "./view.ts";
import "./fonts.css";
import "./style.css";

const updateLabels = {
  idle: "Check for updates", checking: "Checking for updates…", available: "Download update",
  "up-to-date": "Up to date", downloaded: "Restart to update", error: "Update unavailable",
  downloading: "Downloading update…",
};

function LocalAshbalStatus({ account }) {
  const [connection, setConnection] = useState(null);
  useEffect(() => {
    let active = true;
    let checking = false;
    async function check() {
      if (checking) return;
      checking = true;
      try {
        const status = await window.attendance.getLocalAshbalStatus();
        if (active) setConnection(status);
      } catch {
        if (active) setConnection(null);
      } finally {
        checking = false;
      }
    }
    void check();
    const timer = setInterval(check, 10_000);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);

  const offline = connection?.online === false;
  const title = !connection ? "Checking local Ashbal…" : offline ? "Local Ashbal is offline" : "Local Ashbal is online";
  const Icon = offline ? ServerOff : Server;
  let detail;
  if (offline) detail = "Start the local Ashbal server to load courses.";
  else if (connection && !account?.name) detail = "Sign in to Ashbal in Settings to load courses.";
  else if (connection && !account.syncEnabled) detail = "Reconnect Ashbal in Settings to enable sync.";
  else if (connection && !account?.courses?.length) detail = "No courses are available to this Ashbal account.";

  return <div className="ashbal-connection" data-offline={offline} role="status">
    <Icon aria-hidden="true" />
    <div>
      <div className="ashbal-connection-title">
        <strong><Text>{title}</Text></strong>
        {connection && <span className="sub" dir="ltr">{connection.address}</span>}
      </div>
      {detail && <p className="detail"><Text>{detail}</Text></p>}
    </div>
  </div>;
}

function App() {
  const { attendance: state, lang, font, error, confirmation } = useAppState();
  const t = useMemo(() => (message) => translate(message, lang), [lang]);
  const [dashboard, setDashboard] = useState(false);
  const [historyView, setHistoryView] = useState(null);
  const [dismissedUpdate, setDismissedUpdate] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [selectingCourse, setSelectingCourse] = useState(false);
  const mode = screenForPhase(state.phase);
  const screen = dashboard && mode === "ready" ? "dashboard" : mode;
  const reconnectAttempted = useRef(false);
  const needsSync = Boolean(state.ashbal?.courseId && !state.ashbal.syncEnabled && state.present?.length);
  useEffect(() => {
    if (!state.ashbal?.name || state.ashbal.syncEnabled) reconnectAttempted.current = false;
    if (!needsSync || mode !== "ready" || reconnectAttempted.current || state.ashbal.signingIn) return;
    reconnectAttempted.current = true;
    void runAction(() => window.attendance.signInAshbal());
  }, [needsSync, mode, state.ashbal]);
  const update = state.update?.enabled ? state.update : null;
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
    setHistoryView(null);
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

  const message = error || state.error;
  const courses = state.ashbal?.courses || [];
  const history = screen === "dashboard" ? historyView : null;
  const courseId = history ?? state.ashbal?.courseId;
  const coursePicker = courses.length > 0 && (
    <div className="course-picker">
      <label htmlFor="ashbal-course"><Text>Course</Text></label>
      <span className="course-field" data-hint="K">
        <select id="ashbal-course" aria-keyshortcuts="Control+K" className="input"
          value={courseId} disabled={selectingCourse || Boolean(state.enroll)}
          onChange={async (event) => {
            const id = event.target.value;
            if (screen === "dashboard" && (id === "" || id === "legacy")) {
              setHistoryView(id);
              return;
            }
            setHistoryView(null);
            if (id === state.ashbal.courseId) return;
            setSelectingCourse(true);
            try { await runAction(() => window.attendance.selectAshbalCourse(id), "Could not save the selected course."); }
            finally { setSelectingCourse(false); }
          }}>
          {screen === "dashboard" && <option value="">{t("Local attendance")}</option>}
          {screen === "dashboard" && state.legacyDashboard?.length > 0 &&
            <option value="legacy">{t("Before course sync")}</option>}
          {courses.map(({ id, name }) => <option key={id} dir="auto" value={id}>{name}</option>)}
        </select>
      </span>
      {history === null && state.ashbal.canOpenAshbalCourse && <Button id="open-ashbal-course" shortcut={screen === "ready" ? "O" : undefined} variant="ghost" disabled={selectingCourse}
        aria-label={t("Open course attendance in Ashbal")} title={t("Open course attendance in Ashbal")}
        onClick={() => runAction(() => window.attendance.openAshbalCourse(state.ashbal.courseId, state.ashbal.attendanceContext))}>
        <ExternalLink aria-hidden="true" />
      </Button>}
    </div>
  );
  return (<TranslationContext.Provider value={t}>
    <div className="window-caption" aria-hidden="true" />
    <div className="app">
      <Navigation screen={screen} linking={state.phase === "linking"} onNavigate={navigate}
        dashboardDisabled={mode === "pending" || (mode === "config" && !state.canCloseSettings)}
        update={update && { label, busy: updateBusy, error: t(update.error) }} onUpdate={updateAction} />
      <main className="workspace">
        {message && <p id="error" role="alert">{t(message)}</p>}
        {state.localEnvironment === "dev" && ["ready", "dashboard", "config"].includes(screen) &&
          <LocalAshbalStatus account={state.ashbal} />}
        {screen === "dashboard" && coursePicker}
        {screen === "ready" && needsSync && <p className="detail" role="status">
          <Text>{state.ashbal.signingIn ? "Approve attendance sync in your browser." : "Reconnect Ashbal in Settings to enable sync."}</Text>
        </p>}
        {screen === "ready" && state.localEnvironment !== "dev" && state.ashbal?.name && !courses.length &&
          <p className="detail" role="status">
            <Text>{state.ashbal.syncEnabled ? "No courses are available to this Ashbal account." : "Reconnect Ashbal in Settings to enable sync."}</Text>
          </p>}
        {screen === "ready" && <AttendanceScreen state={state} coursePicker={coursePicker} />}
        {screen === "dashboard" && <DashboardScreen key={state.ashbal?.attendanceContext}
          localDays={history === "legacy" ? state.legacyDashboard : state.dashboard}
          courseId={history === null ? state.ashbal?.courseId : undefined} context={state.ashbal?.attendanceContext}
          onClose={() => setDashboard(false)} />}
        {screen === "pending" && <EnrollmentScreen state={state} />}
        {screen === "prints" && <FingerprintsScreen detail={state.detail} canLink={Boolean(state.ashbal?.name)} />}
        {screen === "config" && <SettingsScreen state={state} lang={lang} font={font} />}
      </main>
    </div>
    {showUpdate && <Card id="update-dialog" className="update-dialog" role="dialog" aria-labelledby="update-dialog-title"
      onKeyDown={(event) => { if (event.key === "Escape") setDismissedUpdate(updateKey); }}>
      <div className="panel-heading">
        <h2 id="update-dialog-title"><Text>Software update</Text></h2>
        <Button id="update-dialog-close" variant="ghost" aria-label={t("Close")} onClick={() => setDismissedUpdate(updateKey)}>
          <X aria-hidden="true" />
        </Button>
      </div>
      <p id="update-dialog-detail" className="detail" role="status">{update.error ? t(update.error) : label}</p>
      {["downloading", "downloaded"].includes(status) && <progress id="update-progress" max="100" value={percent} />}
      {status !== "downloading" && <div className="actions">
        <Button id="update-dialog-action" variant="primary" onClick={updateAction} disabled={updateBusy}>
          {t(update.error ? "Try again" : updateLabels[status])}
        </Button>
      </div>}
    </Card>}
    <ConfirmationDialog request={confirmation} />
  </TranslationContext.Provider>);
}

createRoot(document.getElementById("app")).render(<App />);
connectAttendance();
