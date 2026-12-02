import type { ReactNode } from "react";

import { Tooltip } from "./tooltip";

/**
 * Icon-only control for tables and dense toolbars with a styled tooltip and
 * an accessible label.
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
  tone?: "default" | "success" | "warning" | "danger";
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        className={`icon-action${
          tone === "success"
            ? " icon-action--success"
            : tone === "warning"
              ? " icon-action--warning"
              : tone === "danger"
                ? " icon-action--danger"
                : ""
        }`}
        disabled={disabled}
        aria-label={label}
        onClick={onClick}
      >
        {children}
      </button>
    </Tooltip>
  );
}