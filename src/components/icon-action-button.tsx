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
  children,
}: {
  label: string;
  onClick: () => void;
  tone?: "default" | "warning";
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`icon-action${
        tone === "warning" ? " icon-action--warning" : ""
      }`}
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}