import { ConfirmationDialog } from "./ConfirmationDialog.jsx";
﻿import { render } from "solid-js/web";
import { Button } from "./ui.jsx";
import { Navigation } from "./screens/Navigation.jsx";
import { AttendanceScreen } from "./screens/AttendanceScreen.jsx";
import { DashboardScreen } from "./screens/DashboardScreen.jsx";
import { EnrollmentScreen } from "./screens/EnrollmentScreen.jsx";
import { FingerprintsScreen } from "./screens/FingerprintsScreen.jsx";
import { SettingsScreen } from "./screens/SettingsScreen.jsx";
import "./fonts.css";
import "./style.css";

let controller;

async function undoToday(person) {
  await (await controller).undoToday(person);
}

function App() {
  return (<>
    <div class="app">
      <Navigation />
      <div id="test-mode-indicator" role="status" data-i18n="Test mode · Attendance stays on this device" hidden>Test mode · Attendance stays on this device</div>
      <AttendanceScreen onUndo={undoToday} />
      <DashboardScreen />
      <EnrollmentScreen />
      <FingerprintsScreen />
      <SettingsScreen />
      <p id="error" hidden></p>
      <footer>
        <span id="sync"></span>
      </footer>
    </div>
    <dialog id="test-mode-progress" aria-labelledby="test-mode-progress-label">
      <p id="test-mode-progress-label" data-i18n="Changing test mode. Wait for the scanner to finish.">Changing test mode. Wait for the scanner to finish.</p>
    </dialog>
    <div id="update-dialog" class="update-dialog" role="dialog" aria-modal="false" aria-labelledby="update-dialog-title" hidden>
      <div class="update-dialog-card">
        <div class="update-dialog-head">
          <strong id="update-dialog-title" data-i18n="Software update">Software update</strong>
          <Button id="update-dialog-close" class="ghost" type="button" data-i18n-aria="Close" aria-label="Close">×</Button>
        </div>
        <p id="update-dialog-detail" class="detail"></p>
        <progress id="update-progress" max="100" value="0"></progress>
        <div class="update-dialog-actions">
          <Button id="update-dialog-action" class="primary" type="button"></Button>
        </div>
      </div>
    </div>
    <ConfirmationDialog />
  </>);
}

render(() => <App />, document.getElementById("app"));
controller = import("./controller.js");
