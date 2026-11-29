// Button, Input, Card and Alert Dialog are adapted from the shadcn/ui
// Radix registry (https://ui.shadcn.com), styled with the desktop app's CSS tokens.
import { Slot } from "@radix-ui/react-slot";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslation } from "./state.js";

export function Button({ asChild = false, variant = "secondary", className = "", ...props }) {
  const Component = asChild ? Slot : "button";
  return <Component data-slot="button" className={`button ${variant} ${className}`}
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
  return <Input id={id} type="search" aria-keyshortcuts="Control+F"
    placeholder={t("Type a name")} autoComplete="off" {...props} />;
}

export function StudentLabel({ student, count = 0, showId = true }) {
  const t = useTranslation();
  return <span className="student-label">
    <span dir="auto">{student.studentName || (showId && student.studentId) || t("Student")}</span>
    {showId && student.studentId && student.studentId !== student.studentName &&
      <span className="sub" dir="ltr">{student.studentId}</span>}
    {count > 0 && <span className="sub">{t(count === 1 ? "1 print" : `${count} prints`)}</span>}
  </span>;
}
