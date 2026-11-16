import type { StatusDescriptor } from "@/lib/admin-ui";

/**
 * Status pill. The state is always carried by a readable label, never by the
 * color alone.
 */
export function StatusPill({
  status,
  className,
}: {
  status: StatusDescriptor;
  className?: string;
}) {
  return (
    <span
      className={`pill pill--${status.tone}${className ? ` ${className}` : ""}`}
    >
      <span className="dot" aria-hidden="true" />
      {status.label}
    </span>
  );
}
