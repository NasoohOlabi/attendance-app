import { createSignal, For, Show } from "solid-js";
import { Dialog } from "@kobalte/core/dialog";
import { language, t } from "./state.js";
import { profileFieldLabel, profileFieldValue } from "./i18n.js";
import { Button } from "./ui.jsx";

const [request, setRequest] = createSignal(null);
let answer;
let opener;

export function askConfirm(details) {
  return new Promise((resolve) => {
    answer?.(false);
    if (!request()) opener = document.activeElement;
    answer = resolve;
    setRequest(details);
  });
}

export function closeConfirm(accepted = false) {
  const resolve = answer;
  answer = undefined;
  setRequest(null);
  resolve?.(accepted);
}

export function ConfirmationDialog() {
  let cancelButton;
  return (
    <Dialog open={Boolean(request())} onOpenChange={(open) => !open && closeConfirm()}>
      <Dialog.Portal>
        <Dialog.Overlay class="confirm-overlay" />
        <Dialog.Content id="confirm" class="confirm-card"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancelButton?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener?.isConnected) opener.focus();
            opener = undefined;
          }}>
          <Dialog.Title as="h2" id="confirm-title">{t(request()?.title)}</Dialog.Title>
          <p id="confirm-who" hidden={!request()?.name}>
            <span id="confirm-name" dir="auto">{request()?.name}</span>
          </p>
          <p id="confirm-id" dir="ltr" hidden={!request()?.id}>{request()?.id}</p>
          <Dialog.Description id="confirm-detail" class="detail" hidden={!request()?.detail}>
            {t(request()?.detail)}
          </Dialog.Description>
          <dl id="confirm-profile-fields" class="profile-fields" hidden={!request()?.fields?.length}>
            <For each={request()?.fields}>{(field) => (
              <>
                <dt dir="auto">{profileFieldLabel(field.label, language())}</dt>
                <dd dir={field.kind === "phone" ? "ltr" : "auto"}>{profileFieldValue(field, language())}</dd>
              </>
            )}</For>
          </dl>
          <div class="actions">
            <Button id="confirm-cancel" ref={(element) => { cancelButton = element; }}
              class="secondary" onClick={() => closeConfirm()}>
              {t(request()?.canConfirm === false ? "Close" : "Cancel")}
            </Button>
            <Show when={request()?.canConfirm !== false}>
              <Button id="confirm-ok" class={request()?.tone === "primary" ? "primary" : "danger"}
                onClick={() => closeConfirm(true)}>{t(request()?.confirmLabel)}</Button>
            </Show>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
