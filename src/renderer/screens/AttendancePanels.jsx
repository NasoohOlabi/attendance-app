import { createMemo, For, Show } from "solid-js";
import { Button } from "../ui.jsx";
import { attendanceState, t } from "../state.js";
import { presentTrace } from "../view.js";

const ICONS = {
  wait: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 18.5V15"/><path d="M9.2 16.2c.2-1.6.7-2.5.7-4.4a2.1 2.1 0 0 1 4.2 0c0 1.8.3 2.6.5 3.8"/><path d="M6.6 15c.3-1.5.8-2.4.8-4.8a4.6 4.6 0 0 1 9.2 0c0 2 .2 3 .5 4.2"/></svg>`,
  listen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><path d="M8.4 8.4a5.1 5.1 0 0 1 7.2 0"/><path d="M8.4 15.6a5.1 5.1 0 0 0 7.2 0"/><path d="M5.6 5.6a9 9 0 0 1 12.8 0"/><path d="M5.6 18.4a9 9 0 0 0 12.8 0"/></svg>`,
  again: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12a7.5 7.5 0 1 1-2-5.1"/><path d="M19.5 4.5V9H15"/></svg>`,
  ready: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 12.5 10 16l7.5-8"/></svg>`,
  down: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 18.5V15"/><path d="M9.2 16.2c.2-1.6.7-2.5.7-4.4a2.1 2.1 0 0 1 4.2 0c0 1.8.3 2.6.5 3.8"/><path d="M6.6 15c.3-1.5.8-2.4.8-4.8a4.6 4.6 0 0 1 9.2 0c0 2 .2 3 .5 4.2"/></svg>`,
  saved: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 12.5 10 16l7.5-8"/></svg>`,
  picture: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.1" fill="currentColor" stroke="none"/><path d="m4 16 4.2-3.6 2.8 2.4 2-1.6L20 17.5"/></svg>`,
  match: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 12.5 10 16l7.5-8"/></svg>`,
  miss: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><path d="M9 12h6"/></svg>`,
  idle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="7"/></svg>`,
  trouble: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><path d="M12 8.2v5"/><circle cx="12" cy="16.2" r="0.7" fill="currentColor" stroke="none"/></svg>`,
  quiet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/></svg>`,
};

function presentItem(item) {
  if (typeof item === "string") return { name: item, studentId: "", rowNumber: 0, time: "", logRow: 0 };
  return {
    name: item?.name || "",
    studentId: item?.studentId || "",
    rowNumber: Number(item?.rowNumber) || 0,
    time: item?.time || "",
    logRow: Number(item?.logRow) || 0,
  };
}


export function Today(props) {
  const names = () => attendanceState().present;
  const people = createMemo(
    () => (Array.isArray(names()) ? names() : []).map(presentItem).filter((person) => person.name),
    [],
    { equals: (previous, next) => JSON.stringify(previous) === JSON.stringify(next) },
  );
  return (
    <aside id="today" class="today" aria-label={t("Here today")}>
      <div class="today-heading">
        <p class="label">{t("Today")}</p>
        <p class="today-count" id="today-count">
          <span dir="ltr">{Array.isArray(names()) ? people().length : "–"}</span>
        </p>
      </div>
      <p id="today-empty" class="today-empty" hidden={people().length > 0}>
        {t(Array.isArray(names()) ? "No one yet" : "Loading attendance")}
      </p>
      <ol id="today-list" class="today-list">
        <For each={people()}>{(person) => (
          <li>
            <span class="today-name" dir="auto">{person.name}</span>
            <span class="today-time" dir="ltr">{person.time}</span>
            <Button class="today-undo" onClick={() => props.onUndo(person)}>{t("Undo")}</Button>
          </li>
        )}</For>
      </ol>
    </aside>
  );
}

export function ScanTrace() {
  const steps = createMemo(() => presentTrace(attendanceState().trace));
  return (
    <ol id="trace" class="log" hidden={steps().length === 0}>
      <For each={steps()}>{(step) => (
        <li class={["log-" + step.tone, step.live ? "log-now" : ""].join(" ")}>
          <span class="log-icon" aria-hidden="true" innerHTML={ICONS[step.tone] || ICONS.quiet} />
          <span class="log-title">
            <Show when={step.tone === "match" && step.title.startsWith("Matched ")} fallback={t(step.title)}>
              {t("Matched")} <span dir="auto">{step.title.slice("Matched ".length)}</span>
            </Show>
          </span>
          <Show when={step.meta}><span class="log-meta" dir="ltr">{step.meta}</span></Show>
        </li>
      )}</For>
    </ol>
  );
}
