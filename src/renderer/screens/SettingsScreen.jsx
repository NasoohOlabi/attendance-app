import {
  CaseSensitive, Check, CircleUserRound, Database, Fingerprint, FolderOpen,
  Languages, LogIn, LogOut, RefreshCw, ScanLine, Trash2, X,
} from "lucide-react";
import { useState } from "react";
import { Button, Card, Input, PageHeading, Text } from "../ui.tsx";
import { askConfirm, chooseFont, chooseLanguage, runAction, useTranslation } from "../state.js";

const fonts = {
  cairo: "Cairo", tajawal: "Tajawal", plex: "IBM Plex Sans Arabic", naskh: "Noto Naskh Arabic",
};
const signInError = "Restart Masjid Attendance and try Ashbal sign-in again.";

export function SettingsScreen({ state, lang, font }) {
  const t = useTranslation();
  const [path, setPath] = useState(state.config?.zk4500Cli || "");
  const [busy, setBusy] = useState("");
  const [retryContext, setRetryContext] = useState(null);
  const { config, ashbal = {}, localEnvironment } = state;
  const reconnect = ashbal.name && !ashbal.syncEnabled;

  async function perform(name, action, fallback) {
    setBusy(name);
    try { return await runAction(action, fallback); }
    finally { setBusy(""); }
  }

  async function retrySync() {
    const context = ashbal.attendanceContext;
    const result = await perform("sync", () => window.attendance.retryAshbalSync(context), "Try again");
    if (result?.ok) setRetryContext(context);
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
      <PageHeading title="Settings" detail={state.detail === "Ashbal account and scanner." ? undefined : state.detail}
        action={<p className="app-version"><Text>Version</Text> <strong id="app-version" dir="ltr">{state.appVersion || state.update?.version || "—"}</strong></p>} />
      <div className="settings-page">
        <Card>
          <div className="setting-row">
            <h2 id="local-environment-label" className="setting-title"><Database aria-hidden="true" /><Text>Data environment</Text></h2>
            <div className="choices" role="group" aria-labelledby="local-environment-label">
              {Object.entries({ prod: "Production", dev: "Local dev" }).map(([id, label]) => (
                <Button key={id} id={`local-${id}`} aria-pressed={localEnvironment === id}
                  disabled={Boolean(busy || ashbal.signingIn)}
                  onClick={() => perform("environment", () => window.attendance.setLocalEnvironment(id), "Could not change the local environment.")}>
                  <Text>{label}</Text>
                </Button>
              ))}
            </div>
          </div>
          <p className="detail"><Text>Production connects to Railway. Local dev uses the Ashbal server on this computer and keeps its own records.</Text></p>
        </Card>
        <Card id="ashbal-fields" className="setting-group">
          <h2 className="setting-title"><CircleUserRound aria-hidden="true" /><Text>Ashbal account</Text></h2>
          <div className="setting-row">
            <div className="account-summary">
              {ashbal.name && <p id="ashbal-name"><bdi>{ashbal.name}</bdi></p>}
              <p id="ashbal-status" className="detail" role="status">{t(ashbal.message ||
                (ashbal.signingIn ? "Complete sign-in in your browser." : ashbal.name ? "Signed in to Ashbal" : "Signed out of Ashbal"))}</p>
            </div>
            <div className="actions">
              <Button id="sign-in-ashbal" shortcut="L" variant="primary" hidden={ashbal.syncEnabled || ashbal.signingIn}
                disabled={busy === "account"}
                onClick={() => perform("account", () => window.attendance.signInAshbal(), signInError)}>
                <LogIn aria-hidden="true" /><Text>{reconnect ? "Reconnect Ashbal" : "Sign in with Ashbal"}</Text>
              </Button>
              <Button id="cancel-ashbal-sign-in" hidden={!ashbal.signingIn} onClick={() => runAction(() => window.attendance.cancelAshbalSignIn(), signInError)}>
                <X aria-hidden="true" /><Text>Cancel sign-in</Text>
              </Button>
              <Button id="sign-out-ashbal" hidden={!ashbal.name || ashbal.signingIn} disabled={busy === "account"}
                onClick={() => perform("account", () => window.attendance.signOutAshbal(), signInError)}>
                <LogOut aria-hidden="true" /><Text>Sign out</Text>
              </Button>
            </div>
          </div>
          {ashbal.syncEnabled && <p id="ashbal-sync-enabled" className="detail"><Text>Course and attendance sync are enabled. Student details appear on check-in.</Text></p>}
          {ashbal.syncEnabled && state.pendingAshbalChanges != null && <div className="setting-row">
            <p className="detail" role="status">
              <Text>Queued changes (all courses)</Text>{" "}
              <strong className="count" id="ashbal-queued" dir="ltr">{state.pendingAshbalChanges}</strong>
            </p>
            <Button id="retry-ashbal-sync" shortcut="R" disabled={Boolean(busy || !state.pendingAshbalChanges)} onClick={retrySync}>
              <RefreshCw aria-hidden="true" /><Text>Retry sync</Text>
            </Button>
            {retryContext === ashbal.attendanceContext && state.pendingAshbalChanges > 0 &&
              <p role="status" className="detail"><Text>Retry requested. The app will keep trying automatically.</Text></p>}
          </div>}
          {reconnect && !ashbal.signingIn && <p className="detail"><Text>Reconnect once to enable course sync, attendance sync and student details.</Text></p>}
        </Card>
        <Card className="settings-wide setting-selects">
          <label className="field" htmlFor="settings-language">
            <span className="setting-title"><Languages aria-hidden="true" /><Text>Language</Text></span>
            <select id="settings-language" className="input" value={lang} onChange={(event) => chooseLanguage(event.target.value)}>
              <option value="en" lang="en">English</option>
              <option value="ar" lang="ar">العربية</option>
            </select>
          </label>
          <label className="field" htmlFor="settings-font">
            <span className="setting-title"><CaseSensitive aria-hidden="true" /><Text>Arabic font</Text></span>
            <select id="settings-font" className="input" value={font} onChange={(event) => chooseFont(event.target.value)}>
              {Object.entries(fonts).map(([id, name]) => <option key={id} value={id} lang="en">{name}</option>)}
            </select>
          </label>
        </Card>
        <Card as="section" aria-labelledby="scanner-settings-title" className="settings-wide setting-group">
          <h2 id="scanner-settings-title" className="setting-title"><ScanLine aria-hidden="true" /><Text>Scanner</Text></h2>
          <div className="field">
            <label htmlFor="cfg-exe"><Text>Scanner program</Text></label>
            <div className="file-row">
              <Input id="cfg-exe" type="text" dir="ltr" value={path} onChange={(event) => setPath(event.target.value)} title={path} />
              <Button className="browse" shortcut="B" data-pick="exe" onClick={async () => {
                const picked = await runAction(() => window.attendance.pickFile("exe"));
                if (picked) setPath(picked);
              }}><FolderOpen aria-hidden="true" /><Text>Browse</Text></Button>
            </div>
          </div>
          <div className="setting-row">
            <div className="scanner-storage">
              <p className="detail"><Text>Prints are stored in</Text></p>
              <p id="cfg-dir" className="path" dir="ltr">{state.fingerprintDir || config?.fingerprintDir || ""}</p>
            </div>
            <div className="actions scanner-actions">
              <Button id="save" shortcut="S" variant="primary" disabled={busy === "save"}
                onClick={() => perform("save", () => window.attendance.saveConfig({ zk4500Cli: path }))}>
                <Check aria-hidden="true" /><Text>Save</Text>
              </Button>
              {state.canCloseSettings && <Button id="cancel" onClick={() => runAction(() => window.attendance.closeSettings())}>
                <X aria-hidden="true" /><Text>Cancel</Text>
              </Button>}
            </div>
          </div>
        </Card>
        <Card className="settings-wide setting-row">
          <h2 className="setting-title"><Fingerprint aria-hidden="true" /><Text>Fingerprints</Text></h2>
          <Button id="clear-prints" variant="danger" disabled={busy === "clear"} onClick={clearPrints}>
            <Trash2 aria-hidden="true" /><Text>Delete all fingerprints</Text>
          </Button>
        </Card>
      </div>
    </section>
  );
}
