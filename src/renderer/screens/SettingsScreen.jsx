import { Button } from "../ui.jsx";

export function SettingsScreen() {
  return (
    <section id="config" hidden>
      <div class="hero">
        <h1 data-i18n="Settings">Settings</h1>
        <p class="detail" id="config-detail">Ashbal account and scanner.</p>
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
      <div id="ashbal-fields" class="field field-wide">
        <p id="ashbal-status" role="status"></p>
        <p id="ashbal-name" dir="auto" hidden></p>
        <div class="actions">
          <Button id="sign-in-ashbal" class="primary" type="button" data-i18n="Sign in with Ashbal">Sign in with Ashbal</Button>
          <Button id="cancel-ashbal-sign-in" class="secondary" type="button" data-i18n="Cancel sign-in" hidden>Cancel sign-in</Button>
          <Button id="sign-out-ashbal" class="secondary" type="button" data-i18n="Sign out" hidden>Sign out</Button>
        </div>
        <p class="detail" data-i18n="Attendance is saved on this device.">Attendance is saved on this device.</p>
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
