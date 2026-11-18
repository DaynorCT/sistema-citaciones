"use client";

import type { ReactNode } from "react";

/**
 * Icon-only control for tables and dense toolbars. The label is shown as a
 * native tooltip (`title`) and exposed to assistive tech via `aria-label`.
 */
export function IconActionButton({
  label,
  onClick,
  tone = "default",
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  tone?: "default" | "warning" | "danger";
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`icon-action${
        tone === "warning"
          ? " icon-action--warning"
          : tone === "danger"
            ? " icon-action--danger"
            : ""
      }`}
      disabled={disabled}
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}