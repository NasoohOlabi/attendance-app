import { Fragment, useRef } from "react";
import { profileFieldLabel, profileFieldValue } from "./i18n.js";
import { closeConfirm, useTranslation } from "./state.js";
import { AlertDialog, Button, Confirmation } from "./ui.jsx";

export function ConfirmationDialog({ request }) {
  const t = useTranslation();
  const opener = useRef(null);
  if (!request) return null;

  return (
    <Confirmation open onDismiss={() => closeConfirm()} onOpenChange={(open) => !open && closeConfirm()}>
      <AlertDialog.Content id="confirm" className="confirm-card"
        onOpenAutoFocus={() => { opener.current = request.opener; }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}>
        <AlertDialog.Title id="confirm-title">{t(request.title)}</AlertDialog.Title>
        {request.name && <p id="confirm-who"><span id="confirm-name" dir="auto">{request.name}</span></p>}
        {request.id && <p id="confirm-id" dir="ltr">{request.id}</p>}
        <AlertDialog.Description id="confirm-detail" className="detail">
          {t(request.detail || request.title)}
        </AlertDialog.Description>
        {request.fields?.length > 0 && <dl id="confirm-profile-fields" className="profile-fields">
          {request.fields.map((field, index) => <Fragment key={index}>
            <dt dir="auto">{profileFieldLabel(field.label)}</dt>
            <dd dir={field.kind === "phone" ? "ltr" : "auto"}>{profileFieldValue(field)}</dd>
          </Fragment>)}
        </dl>}
        <div className="actions">
          <AlertDialog.Cancel asChild>
            <Button id="confirm-cancel">{t(request.canConfirm === false ? "Close" : "Cancel")}</Button>
          </AlertDialog.Cancel>
          {request.canConfirm !== false &&
            <Button id="confirm-ok" variant={request.tone || "danger"} onClick={() => closeConfirm(true)}>
              {t(request.confirmLabel)}
            </Button>}
        </div>
      </AlertDialog.Content>
    </Confirmation>
  );
}
