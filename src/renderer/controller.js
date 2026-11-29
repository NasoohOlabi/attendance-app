import { useEffect, useState } from "react";
import { askConfirm, runAction } from "./state.js";

export function useStudentSearch(load, query, page = 1, delay = 0, revision) {
  const [response, setResponse] = useState(null);

  useEffect(() => {
    if (query === null) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await load(query, page);
        if (active) setResponse({ query, page, revision, result });
      } catch {
        if (active) setResponse({ query, page, revision, result: { error: "Try again" } });
      }
    }, delay);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [load, query, page, delay, revision]);

  if (query === null || response?.query !== query || response?.page !== page || response?.revision !== revision) return null;
  return response.result;
}

export async function discardScans() {
  if (await askConfirm({
    title: "Drop these scans?",
    detail: "These scans are dropped. No student is saved.",
    confirmLabel: "Drop scans",
  })) await runAction(() => window.attendance.discardScans(), "Close the app and open it again, then cancel.");
}

export function useShortcutKeys(screen, cancelManual) {
  useEffect(() => {
    if (!screen) return;
    function onKey(event) {
      if (event.defaultPrevented || event.isComposing || event.repeat ||
          document.querySelector("#confirm, dialog[open], #update-dialog")) return;
      if (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
        const id = { pending: "search", prints: "prints-search", ready: "manual-search" }[screen];
        const input = id && document.getElementById(id);
        if ((event.code === "KeyF" || event.key.toLowerCase() === "f") && input && !input.disabled) {
          event.preventDefault();
          input.focus();
          input.select();
        } else if (event.code === "Comma" || event.key === ",") {
          const settings = document.getElementById("settings");
          if (!settings.disabled) {
            event.preventDefault();
            settings.click();
          }
        }
      } else if (event.key === "Escape" && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
        if (screen === "ready" && cancelManual?.()) {
          event.preventDefault();
          document.getElementById("manual-search").focus();
          return;
        }
        const id = { dashboard: "dashboard-close", config: "cancel", prints: "attendance" }[screen];
        const close = id && document.getElementById(id);
        if (close) {
          event.preventDefault();
          close.click();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [screen, cancelManual]);
}
