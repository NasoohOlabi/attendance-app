import { useSyncExternalStore } from "react";
import { currentLang, currentFont, setLang, setFont, translate } from "./i18n.js";

const listeners = new Set();
let snapshot = {
  attendance: {},
  lang: currentLang(),
  font: currentFont(),
  error: "",
  confirmation: null,
};
let answer;

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function patch(changes) {
  snapshot = { ...snapshot, ...changes };
  for (const listener of listeners) listener();
}

export function useAppState() {
  return useSyncExternalStore(subscribe, () => snapshot);
}

export function useTranslation() {
  const lang = useSyncExternalStore(subscribe, () => snapshot.lang);
  return (message) => translate(message, lang);
}

export function chooseLanguage(lang) {
  patch({ lang: setLang(lang) });
}

export function chooseFont(font) {
  patch({ font: setFont(font) });
}

export function askConfirm(details) {
  return new Promise((resolve) => {
    answer?.(false);
    answer = resolve;
    patch({ confirmation: { ...details, opener: snapshot.confirmation?.opener ?? document.activeElement } });
  });
}

export function closeConfirm(accepted = false) {
  const resolve = answer;
  answer = undefined;
  patch({ confirmation: null });
  resolve?.(accepted);
}

export async function runAction(action, fallback) {
  if (snapshot.error) patch({ error: "" });
  try {
    const result = await action();
    if (result?.ok === false) patch({ error: result.error || fallback || "" });
    return result;
  } catch {
    patch({ error: fallback || "Try again" });
    return null;
  }
}

export function connectAttendance() {
  let receivedUpdate = false;
  function render(attendance) {
    if (Boolean(snapshot.attendance.testMode) !== Boolean(attendance.testMode)) closeConfirm();
    patch({ attendance });
  }
  window.attendance.onState((attendance) => {
    receivedUpdate = true;
    render(attendance);
  });
  void runAction(async () => {
    const attendance = await window.attendance.getState();
    if (!receivedUpdate) render(attendance);
  });
}
