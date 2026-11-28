import { createSignal } from "solid-js";
import { currentLang, translate } from "./i18n.js";

export const [attendanceState, setAttendanceState] = createSignal({});
export const [language, setLanguage] = createSignal(currentLang());

export function t(message) {
  return translate(message, language());
}
