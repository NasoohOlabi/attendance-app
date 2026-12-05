import { useState } from "react";
import { Button, Card, Input, PageHeading, Text } from "../ui.jsx";
import { askConfirm, chooseFont, chooseLanguage, runAction, useTranslation } from "../state.js";

const fonts = {
  cairo: "Cairo", tajawal: "Tajawal", plex: "IBM Plex Sans Arabic", naskh: "Noto Naskh Arabic",
};
const signInError = "Restart Masjid Attendance and try Ashbal sign-in again.";

export function SettingsScreen({ state, lang, font, switching, onTestMode }) {
  const t = useTranslation();
  const [path, setPath] = useState(state.config?.zk4500Cli || "");
  const [channel, setChannel] = useState(state.config?.updateChannel || "stable");
  const [busy, setBusy] = useState("");
  const { config, ashbal = {}, testMode, localEnvironment } = state;

  async function perform(name, action, fallback) {
    setBusy(name);
    try { return await runAction(action, fallback); }
    finally { setBusy(""); }
  }

  async function clearPrints() {
    const accepted = await askConfirm({
      title: "Delete all fingerprints?",
      detail: "Remove all saved fingerprints from this computer.",
      confirmLabel: "Delete fingerprints",
    });
    if (accepted) await perform("clear", () => window.attendance.clearFingerprints(),
      "Close the app and open it again, then delete the fingerprints.");
  }

  return (
    <section id="config" className="screen narrow-screen">
      <PageHeading title="Settings" detail={state.detail || "Ashbal account and scanner."}>
        <p className="app-version"><Text>Version</Text> <strong id="app-version" dir="ltr">{state.appVersion || state.update?.version || "—"}</strong></p>
      </PageHeading>
      <div className="settings-page">
        {localEnvironment && <Card className="setting-card">
          <h2 id="local-environment-label"><Text>Local environment</Text></h2>
          <div className="choices" role="group" aria-labelledby="local-environment-label">
            {Object.entries({ prod: "Prod", dev: "Dev" }).map(([id, label]) => (
              <Button key={id} id={`local-${id}`} aria-pressed={localEnvironment === id}
                disabled={Boolean(busy || testMode || switching || ashbal.signingIn)}
                onClick={() => perform("environment", () => window.attendance.setLocalEnvironment(id), "Could not change the local environment.")}>
                <Text>{label}</Text>
              </Button>
            ))}
          </div>
          <p className="detail"><Text>Dev keeps its own sign-in, student list, fingerprints and attendance.</Text></p>
        </Card>}
        <Card id="ashbal-fields" className="setting-card">
          <h2><Text>Ashbal account</Text></h2>
          <p id="ashbal-status" className="detail" role="status">{t(ashbal.message ||
            (ashbal.signingIn ? "Complete sign-in in your browser." : ashbal.name ? "Signed in to Ashbal" : "Signed out of Ashbal"))}</p>
          {ashbal.name && <p id="ashbal-name" dir="auto">{ashbal.name}</p>}
          <div className="actions">
            <Button id="sign-in-ashbal" variant="primary" hidden={Boolean(ashbal.name) || ashbal.signingIn}
              disabled={testMode || busy === "account"}
              onClick={() => perform("account", () => window.attendance.signInAshbal(), signInError)}><Text>Sign in with Ashbal</Text></Button>
            <Button id="cancel-ashbal-sign-in" hidden={!ashbal.signingIn} onClick={() => runAction(() => window.attendance.cancelAshbalSignIn(), signInError)}>
              <Text>Cancel sign-in</Text>
            </Button>
            <Button id="sign-out-ashbal" hidden={!ashbal.name} disabled={testMode || busy === "account"}
              onClick={() => perform("account", () => window.attendance.signOutAshbal(), signInError)}><Text>Sign out</Text></Button>
          </div>
        </Card>
        <fieldset id="persistent-settings" disabled={testMode} aria-label={t("Settings")}>
          <Card className="setting-card setting-group">
            <div>
              <h2 id="language-label"><Text>Language</Text></h2>
              <div className="choices" role="group" dir="ltr" aria-labelledby="language-label">
                <Button id="lang-en" lang="en" aria-pressed={lang === "en"} onClick={() => chooseLanguage("en")}>English</Button>
                <Button id="lang-ar" lang="ar" aria-pressed={lang === "ar"} onClick={() => chooseLanguage("ar")}>العربية</Button>
              </div>
            </div>
            <div>
              <h2 id="font-label"><Text>Arabic font</Text></h2>
              <div className="choices" role="group" dir="ltr" aria-labelledby="font-label">
                {Object.entries(fonts).map(([id, name]) => <Button key={id} data-font={id} aria-pressed={font === id}
                  onClick={() => chooseFont(id)}>{name}</Button>)}
              </div>
            </div>
          </Card>
          <Card className="setting-card setting-group">
            <h2><Text>Scanner</Text></h2>
            <div className="field">
              <label htmlFor="cfg-exe"><Text>Scanner program</Text></label>
              <div className="file-row">
                <Input id="cfg-exe" type="text" dir="ltr" value={path} onChange={(event) => setPath(event.target.value)} title={path} />
                <Button className="browse" data-pick="exe" onClick={async () => {
                  const picked = await runAction(() => window.attendance.pickFile("exe"));
                  if (picked) setPath(picked);
                }}><Text>Browse</Text></Button>
              </div>
            </div>
            <div>
              <p className="detail"><Text>Prints are stored in</Text></p>
              <p id="cfg-dir" className="path" dir="ltr">{state.fingerprintDir || config?.fingerprintDir || ""}</p>
            </div>
          </Card>
          <Card className="setting-card">
            <h2 id="update-track-label"><Text>Update track</Text></h2>
            <div className="choices" role="group" dir="ltr" aria-labelledby="update-track-label">
              <Button id="track-stable" aria-pressed={channel === "stable"} onClick={() => setChannel("stable")}><Text>Stable</Text></Button>
              <Button id="track-nightly" aria-pressed={channel === "nightly"} onClick={() => setChannel("nightly")}><Text>Nightly</Text></Button>
            </div>
            <p className="detail"><Text>Nightly receives pre-release builds first.</Text></p>
          </Card>
        </fieldset>
        <Card className="setting-card">
          <label htmlFor="test-mode" className="test-mode-label">
            <span><Text>Test mode</Text></span>
            <input type="checkbox" role="switch" id="test-mode" aria-describedby="test-mode-help"
              disabled={switching || Boolean(ashbal.signingIn)} checked={Boolean(testMode)} onChange={(event) => onTestMode(event.target.checked)} />
          </label>
          <p id="test-mode-help" className="detail"><Text>Test attendance appears only on this device, in Today and Dashboard. Turning test mode off or closing the app discards practice marks and fingerprint changes.</Text></p>
        </Card>
        <Card className="setting-card">
          <h2><Text>Fingerprints</Text></h2>
          <Button id="clear-prints" variant="danger" disabled={busy === "clear"} onClick={clearPrints}><Text>Delete all fingerprints</Text></Button>
        </Card>
      </div>
      <div className="actions settings-footer">
        {!testMode && <Button id="save" variant="primary" disabled={busy === "save"}
          onClick={() => perform("save", () => window.attendance.saveConfig({ zk4500Cli: path, updateChannel: channel }))}><Text>Save</Text></Button>}
        {state.canCloseSettings && <Button id="cancel" onClick={() => runAction(() => window.attendance.closeSettings())}>
          <Text>{testMode ? "Done" : "Cancel"}</Text>
        </Button>}
      </div>
    </section>
  );
}
