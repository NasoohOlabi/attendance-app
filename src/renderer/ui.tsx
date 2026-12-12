// Button, Input, Card and Alert Dialog are adapted from the shadcn/ui
// Radix registry (https://ui.shadcn.com), styled with the desktop app's CSS tokens.
import { Slot } from "@radix-ui/react-slot";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import type { ComponentProps, MouseEventHandler, ReactNode } from "react";
import { useTranslation } from "./state.js";

type ButtonProps = ComponentProps<"button"> & {
  asChild?: boolean;
  shortcut?: string;
  shortcutAlias?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
};

export function Button({ asChild = false, variant = "secondary", className = "", shortcut, shortcutAlias, ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";
  const keys = shortcut && [shortcut, shortcutAlias].filter(Boolean).map(key => `Control+${key}`).join(" ");
  return <Component data-slot="button" className={`button ${variant} ${className}`}
    data-hint={shortcut} aria-keyshortcuts={keys}
    {...(!asChild && { type: "button" })} {...props} />;
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input data-slot="input" className={`input ${className}`} {...props} />;
}

type CardProps = ComponentProps<"div"> & { as?: "article" | "aside" | "div" | "section" };

export function Card({ as: Component = "div", className = "", ...props }: CardProps) {
  return <Component data-slot="card" className={`card ${className}`} {...props} />;
}

type ConfirmationProps = ComponentProps<typeof AlertDialog.Root> & {
  onDismiss?: MouseEventHandler<HTMLDivElement>;
};

export function Confirmation({ children, onDismiss, ...props }: ConfirmationProps) {
  return <AlertDialog.Root {...props}>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="confirm-overlay" onClick={onDismiss} />
      {children}
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}

export { AlertDialog };

export function Text({ children }: { children: string }) {
  const t = useTranslation();
  return <span data-i18n={children}>{t(children)}</span>;
}

type PageHeadingProps = {
  title: string;
  detail?: string;
  action?: ReactNode;
  children?: ReactNode;
};

export function PageHeading({ title, detail, action, children }: PageHeadingProps) {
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

export function SearchInput({ id, ...props }: ComponentProps<"input"> & { id: string }) {
  const t = useTranslation();
  return <span data-hint="F">
    <Input id={id} type="search" aria-keyshortcuts="Control+F"
      placeholder={t("Type a name")} autoComplete="off" {...props} />
  </span>;
}

type StudentLabelProps = {
  student: { studentName?: string | null };
  count?: number;
};

export function StudentLabel({ student, count = 0 }: StudentLabelProps) {
  const t = useTranslation();
  return <span className="student-label">
    <span dir="auto">{student.studentName || t("Student")}</span>
    {count > 0 && <span className="sub">{t(count === 1 ? "1 print" : `${count} prints`)}</span>}
  </span>;
}
