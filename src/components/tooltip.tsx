import type { ReactNode } from "react";

/** Reusable styled tooltip that also labels its child control accessibly. */
export function Tooltip({
  content,
  children,
}: {
  content: string;
  children: ReactNode;
}) {
  return (
    <span className="tooltip" data-tooltip={content} aria-label={content}>
      {children}
    </span>
  );
}
