import type { ReactNode } from "react";

/** Loading state announced to assistive technology. */
export function LoadingState({ label }: { label: string }) {
  return (
    <div className="state state--loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

/** Error state with an optional retry action. */
export function ErrorState({
  title = "No se pudo cargar la información",
  message,
  action,
}: {
  title?: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="state" role="alert">
      <h2>{title}</h2>
      <p>{message}</p>
      {action ? <div className="dialog-actions">{action}</div> : null}
    </div>
  );
}

/** Empty state for a list without rows. */
export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="state">
      <h2>{title}</h2>
      <p>{message}</p>
      {action ? <div className="dialog-actions">{action}</div> : null}
    </div>
  );
}

/**
 * Live region for the result of an action. Success messages are polite and
 * errors are assertive.
 */
export function Notice({
  tone,
  message,
}: {
  tone: "ok" | "error" | "info";
  message: string | null;
}) {
  return (
    <div
      className="sr-only"
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
    >
      {message ?? ""}
    </div>
  );
}

/** Visible variant of the notice, used next to the action that produced it. */
export function InlineNotice({
  tone,
  message,
}: {
  tone: "ok" | "error" | "info";
  message: string | null;
}) {
  if (!message) return null;
  return (
    <p className={`notice notice--${tone}`} role="status" aria-live="polite">
      {message}
    </p>
  );
}
