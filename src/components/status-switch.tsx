"use client";

/**
 * Toggle switch for active/suspended (or similar) states.
 * `on` uses the panel info tone (primary); `off` uses professional red (error).
 */
export function StatusSwitch({
  on,
  onToggle,
  labelWhenOn,
  labelWhenOff,
  disabled,
}: {
  on: boolean;
  onToggle: () => void;
  disabled?: boolean;
  /** Tooltip when the switch is on (action will turn it off). */
  labelWhenOn: string;
  /** Tooltip when the switch is off (action will turn it on). */
  labelWhenOff: string;
}) {
  const label = on ? labelWhenOn : labelWhenOff;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`status-switch ${on ? "status-switch--on" : "status-switch--off"}`}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
    >
      <span className="status-switch-track" aria-hidden="true">
        <span className="status-switch-thumb" />
      </span>
    </button>
  );
}