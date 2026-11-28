import { Button } from "../ui.jsx";

export function SettingsScreen() {
  return (
    <section id="config" hidden>
      <div class="hero">
        <h1 data-i18n="Settings">Settings</h1>
        <p class="detail" id="config-detail">Bouty account and scanner.</p>
        <p class="app-version"><span data-i18n="Version">Version</span> <strong id="app-version" dir="ltr">-</strong></p>
      </div>
      <div class="settings-page">
      <div class="test-mode-setting">
        <label for="test-mode" class="test-mode-label">
          <span data-i18n="Test mode">Test mode</span>
          <input type="checkbox" role="switch" id="test-mode" aria-describedby="test-mode-help" disabled />
        </label>
        <p id="test-mode-help" class="detail" data-i18n="Test attendance appears only on this device, in Today and Dashboard. Turning test mode off or closing the app discards practice marks and fingerprint changes.">Test attendance appears only on this device, in Today and Dashboard. Turning test mode off or closing the app discards practice marks and fingerprint changes.</p>
      </div>
      <fieldset id="persistent-settings" class="settings-form-grid" data-i18n-aria="Settings" aria-label="Settings">
      <div id="bouty-fields" class="field field-wide">
        <div id="bouty-sign-in" class="field">
        <label class="field"><span data-i18n="Bouty username">Bouty username</span><input id="bouty-user" type="text" autocomplete="username" dir="ltr" /></label>
        <label class="field"><span data-i18n="Bouty password">Bouty password</span><input id="bouty-password" type="password" autocomplete="new-password" dir="ltr" /></label>
        </div>
        <p id="bouty-status" role="status"></p>
        <div class="actions">
          <Button id="save-bouty" class="primary" type="button" data-i18n="Sign in to Bouty">Sign in to Bouty</Button>
          <Button id="sign-out-bouty" class="secondary" type="button" data-i18n="Sign out" hidden>Sign out</Button>
        </div>
        <p class="detail" data-i18n="Bouty finds attendance days and student enrolments automatically.">Bouty finds attendance days and student enrolments automatically.</p>
        <details id="bouty-advanced" hidden><summary data-i18n="Manual attendance overrides">Manual attendance overrides</summary>
          <p class="detail" data-i18n="Usually leave these empty. A manual override is used only when both a student link and a date are listed here. Otherwise Bouty finds the attendance details automatically.">Usually leave these empty. A manual override is used only when both a student link and a date are listed here. Otherwise Bouty finds the attendance details automatically.</p>
          <section class="bouty-setting-group" aria-labelledby="bouty-days-title">
            <h2 id="bouty-days-title" data-i18n="Attendance dates">Attendance dates</h2>
            <p class="detail" data-i18n="Link a Damascus date to an existing Bouty attendance day ID. This does not create a day. Keep dates while their attendance is waiting to sync.">Link a Damascus date to an existing Bouty attendance day ID. This does not create a day. Keep dates while their attendance is waiting to sync.</p>
            <div id="bouty-days" class="override-list"></div>
            <Button id="add-bouty-day" class="secondary" type="button" data-i18n="Add date">Add date</Button>
          </section>
          <section class="bouty-setting-group" aria-labelledby="bouty-links-title">
            <h2 id="bouty-links-title" data-i18n="Student links">Student links</h2>
            <p class="detail" data-i18n="Link a student ID to their active Bouty enrolment ID. The enrolment ID identifies their registration, not the student.">Link a student ID to their active Bouty enrolment ID. The enrolment ID identifies their registration, not the student.</p>
            <div id="bouty-mapping" class="override-list"></div>
            <Button id="add-bouty-link" class="secondary" type="button" data-i18n="Add student link">Add student link</Button>
          </section>
          <section class="bouty-setting-group" aria-labelledby="bouty-status-title">
            <h2 id="bouty-status-title" data-i18n="Attendance status codes">Attendance status codes</h2>
            <p class="detail" data-i18n="Used with manual overrides. Keep the defaults unless your Bouty administrator gives you different codes.">Used with manual overrides. Keep the defaults unless your Bouty administrator gives you different codes.</p>
            <div class="override-codes">
              <label class="field"><span data-i18n="Present code">Present code</span><input id="bouty-present" type="number" min="1" step="1" required dir="ltr" /></label>
              <label class="field"><span data-i18n="Absent code">Absent code</span><input id="bouty-absent" type="number" min="1" step="1" required dir="ltr" /></label>
            </div>
          </section>
          <Button id="save-bouty-advanced" class="primary" type="button" data-i18n="Save overrides">Save overrides</Button>
        </details>
      </div>
      <div class="field field-wide">
        <span id="language-label" data-i18n="Language">Language</span>
        <div class="lang" role="group" dir="ltr" aria-labelledby="language-label">
            <Button id="lang-en" class="secondary" type="button" data-lang="en" lang="en" aria-pressed="true">English</Button>
            <Button id="lang-ar" class="secondary" type="button" data-lang="ar" lang="ar" aria-pressed="false">العربية</Button>
        </div>
      </div>
      <div class="field">
          <span id="update-track-label" data-i18n="Update track">Update track</span>
          <div class="lang" role="group" dir="ltr" aria-labelledby="update-track-label">
          <Button id="track-stable" class="secondary" type="button" data-track="stable" aria-pressed="true" data-i18n="Stable">Stable</Button>
          <Button id="track-nightly" class="secondary" type="button" data-track="nightly" aria-pressed="false" data-i18n="Nightly">Nightly</Button>
        </div>
        <p class="detail" data-i18n="Nightly receives pre-release builds first.">Nightly receives pre-release builds first.</p>
      </div>
      <div class="field field-wide">
        <span id="font-label" data-i18n="Arabic font">Arabic font</span>
        <div class="fonts" role="group" dir="ltr" aria-labelledby="font-label">
          <Button class="secondary" type="button" data-font="cairo" aria-pressed="true">Cairo</Button>
          <Button class="secondary" type="button" data-font="tajawal" aria-pressed="false">Tajawal</Button>
          <Button class="secondary" type="button" data-font="plex" aria-pressed="false">IBM Plex Sans Arabic</Button>
          <Button class="secondary" type="button" data-font="naskh" aria-pressed="false">Noto Naskh Arabic</Button>
        </div>
      </div>
        <label class="field field-wide"><span data-i18n="Scanner program">Scanner program</span>
        <span class="file-row">
          <input id="cfg-exe" type="text" dir="ltr" />
          <Button class="secondary browse" type="button" data-pick="exe" data-target="cfg-exe" data-i18n="Browse">Browse</Button>
        </span>
      </label>
      <p class="detail field-wide"><span data-i18n="Prints are stored in">Prints are stored in</span> <span id="cfg-dir" dir="ltr"></span></p>
        <p class="detail" data-i18n="Fingerprints are not sent to Bouty.">Fingerprints are not sent to Bouty.</p>
      </fieldset>
      <div class="settings-inline-actions field-wide">
        <Button id="clear-prints" class="danger" type="button" data-i18n="Delete all fingerprints">Delete all fingerprints</Button>
      </div>
      </div>
      <div class="actions">
        <Button id="save" class="primary" type="button" data-i18n="Save">Save</Button>
        <Button id="cancel" class="secondary" type="button" data-i18n="Cancel">Cancel</Button>
      </div>
    </section>
  );
}
