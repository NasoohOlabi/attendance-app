// Button, Input, Card and Alert Dialog are adapted from the shadcn/ui
// Radix registry (https://ui.shadcn.com), styled with the desktop app's CSS tokens.
import { Slot } from "@radix-ui/react-slot";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslation } from "./state.js";

export function Button({ asChild = false, variant = "secondary", className = "", shortcut, shortcutAlias, ...props }) {
  const Component = asChild ? Slot : "button";
  const keys = shortcut && [shortcut, shortcutAlias].filter(Boolean).map(key => `Control+${key}`).join(" ");
  return <Component data-slot="button" className={`button ${variant} ${className}`}
    data-hint={shortcut} aria-keyshortcuts={keys}
    {...(!asChild && { type: "button" })} {...props} />;
}

export function Input({ className = "", ...props }) {
  return <input data-slot="input" className={`input ${className}`} {...props} />;
}

export function Card({ as: Component = "div", className = "", ...props }) {
  return <Component data-slot="card" className={`card ${className}`} {...props} />;
}

export function Confirmation({ children, onDismiss, ...props }) {
  return <AlertDialog.Root {...props}>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="confirm-overlay" onClick={onDismiss} />
      {children}
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}

export { AlertDialog };

export function Text({ children }) {
  const t = useTranslation();
  return <span data-i18n={children}>{t(children)}</span>;
}

export function PageHeading({ title, detail, action, children }) {
  const t = useTranslation();
  return <div className="page-heading">
    <div>
      <h1><Text>{title}</Text></h1>
      {detail && <p className="detail">{t(detail)}</p>}
      {children}
    </div>
    {action}
  </div>;
}

export function SearchInput({ id, ...props }) {
  const t = useTranslation();
  return <span data-hint="F">
    <Input id={id} type="search" aria-keyshortcuts="Control+F"
      placeholder={t("Type a name")} autoComplete="off" {...props} />
  </span>;
}

export function StudentLabel({ student, count = 0 }) {
  const t = useTranslation();
  return <span className="student-label">
    <span dir="auto">{student.studentName || t("Student")}</span>
    {count > 0 && <span className="sub">{t(count === 1 ? "1 print" : `${count} prints`)}</span>}
  </span>;
}
