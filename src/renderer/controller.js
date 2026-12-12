import { useEffect, useMemo, useState } from "react";
import { askConfirm, runAction, useAppState } from "./state.js";
import { createEnrollmentSearch } from "./enrollment-search.mjs";

const students = () => window.attendance.studentRoster();
const enrollment = () => window.attendance.enrollmentRoster();

export function useRosterSearch(query, { enroll = false, revision = 0, open = true } = {}) {
  const { attendance, lang } = useAppState();
  const context = attendance.ashbal?.attendanceContext;
  const refresh = `${attendance.ashbal?.rosterRevision}:${revision}`;
  const result = useStudentSearch(enroll ? enrollment : students, open ? "" : null, context, refresh);
  // Signed-out, failed and stale roster reads have no account to learn from.
  const rank = useMemo(() => result?.scope ? createEnrollmentSearch(result, lang, !enroll) : null,
    [result, lang, enroll]);
  const matches = useMemo(() => rank?.(query), [rank, query]);
  useEffect(() => matches?.observe(), [matches]);
  return { context, result, matches };
}

// Refresh in place. Only a different query or scope (account, course or inventory)
// invalidates the displayed results while the next local read is in flight.
export function useStudentSearch(load, query, scope, refresh) {
  const [response, setResponse] = useState(null);

  useEffect(() => {
    if (query === null) {
      setResponse(null);
      return;
    }
    let active = true;
    async function read() {
      try {
        const result = await load(query);
        if (active) setResponse({ query, scope, result });
      } catch {
        if (active) setResponse({ query, scope, result: { error: "Try again" } });
      }
    }
    void read();
    return () => { active = false; };
  }, [load, query, scope, refresh]);

  if (query === null || response?.query !== query || response?.scope !== scope) return null;
  return response.result;
}

export async function discardScans() {
  if (await askConfirm({
    title: "Drop these scans?",
    detail: "These scans are dropped. No student is saved.",
    confirmLabel: "Drop scans",
  })) await runAction(() => window.attendance.discardScans(), "Close the app and open it again, then cancel.");
}

function moveBetweenRows(event) {
  const active = event.target;
  const inToday = active.matches(".today-undo");
  if (!inToday && !active.matches('input[type="search"], button.student-row')) return;
  const selector = inToday ? ".today-undo" : 'input[type="search"], button.student-row:enabled';
  const items = Array.from(active.closest(".screen").querySelectorAll(selector));
  const next = items[items.indexOf(active) + (event.key === "ArrowDown" ? 1 : -1)];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

export function useShortcutKeys(screen, cancelManual) {
  useEffect(() => {
    if (!screen) return;
    let timer;
    function hideHints() {
      clearTimeout(timer);
      delete document.documentElement.dataset.showHints;
    }
    function onKeyUp(event) {
      if (!event.ctrlKey || event.key === "Control") hideHints();
    }
    function onKey(event) {
      if (event.repeat) return;
      hideHints();
      if (event.defaultPrevented || event.isComposing ||
          document.querySelector("#confirm, dialog[open], #update-dialog")) return;
      if (event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
        if (event.key === "Control") {
          // Avoid flashing hints during quick chords like copy and paste.
          timer = setTimeout(() => { document.documentElement.dataset.showHints = ""; }, 160);
          return;
        }
        // Physical keys keep the same shortcuts on an Arabic keyboard layout.
        const key = event.code === "Comma" ? "," : event.code.replace(/^(Key|Digit)/, "") || event.key.toUpperCase();
        if (key === "Z" && document.activeElement.matches("input, textarea, [contenteditable]")) return;
        const target = Array.from(document.querySelectorAll("[aria-keyshortcuts]")).find((element) =>
          element.ariaKeyShortcuts.split(" ").includes(`Control+${key}`) &&
          !element.matches(":disabled, [aria-current]") && element.checkVisibility());
        if (!target) return;
        event.preventDefault();
        if (target instanceof HTMLOListElement) {
          target.querySelector("button")?.focus();
          return;
        }
        target.focus();
        if (target instanceof HTMLInputElement) target.select();
        else if (target instanceof HTMLSelectElement) target.showPicker();
        else if (target instanceof HTMLButtonElement) target.click();
      } else if (!event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") moveBetweenRows(event);
        if (event.key !== "Escape") return;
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
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", hideHints);
    document.addEventListener("visibilitychange", hideHints);
    return () => {
      hideHints();
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", hideHints);
      document.removeEventListener("visibilitychange", hideHints);
    };
  }, [screen, cancelManual]);
}
