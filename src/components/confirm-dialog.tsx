"use client";

import { useEffect, useRef } from "react";

export interface ConfirmRequest {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
}

/**
 * Explicit confirmation for a destructive transition.
 *
 * The dialog traps the focus, closes with Escape and never performs the
 * action by itself: the caller only receives the confirmation when the user
 * activates the confirm button.
 */
export function ConfirmDialog({
  request,
  pending,
  onConfirm,
  onCancel,
}: {
  request: ConfirmRequest | null;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!request) return;

    const previous = document.activeElement as HTMLElement | null;
    confirmRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable || focusable.length === 0) return;

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus?.();
    };
  }, [request, onCancel]);

  if (!request) return null;

  const tone = request.tone ?? "danger";

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        ref={dialogRef}
      >
        <h2 id="confirm-dialog-title">{request.title}</h2>
        <p id="confirm-dialog-description">{request.description}</p>
        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onCancel}
            disabled={pending}
          >
            {request.cancelLabel ?? "Cancelar"}
          </button>
          <button
            type="button"
            className={`btn ${
              tone === "primary"
                ? "btn--primary"
                : tone === "danger"
                  ? "btn--danger"
                  : "btn--warning"
            }`}
            onClick={onConfirm}
            disabled={pending}
            aria-busy={pending}
            ref={confirmRef}
          >
            {pending ? "Procesando…" : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
