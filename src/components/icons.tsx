/**
 * Navigation icons. They are decorative: every icon is marked with
 * `aria-hidden` and always travels next to a readable label.
 */

const base = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function ExcelIcon() {
  return (
    <svg {...base}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M8 13l4 5m0-5-4 5m7-5v5m0-5 2 5m0-5-2 5" />
    </svg>
  );
}

export function GridIcon() {
  return (
    <svg {...base}>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </svg>
  );
}

export function TeachersIcon() {
  return (
    <svg {...base}>
      <path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1" />
      <circle cx="9.5" cy="7" r="3.5" />
      <path d="M21 19v-1a4 4 0 0 0-3-3.8" />
    </svg>
  );
}

export function LicenseIcon() {
  return (
    <svg {...base}>
      <rect x="2" y="6" width="20" height="13" rx="2" />
      <path d="M2 10h20M6 15h5" />
    </svg>
  );
}

export function CodeIcon() {
  return (
    <svg {...base}>
      <path d="M4 8h16M4 12h10M4 16h13" />
    </svg>
  );
}

export function DeviceIcon() {
  return (
    <svg {...base}>
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </svg>
  );
}

export function AuditIcon() {
  return (
    <svg {...base}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

export function AdministratorsIcon() {
  return (
    <svg {...base}>
      <path d="M12 3 4 7v6c0 4 3.4 7.4 8 8 4.6-.6 8-4 8-8V7z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function UserIcon() {
  return (
    <svg {...base}>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function MailIcon() {
  return (
    <svg {...base}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  );
}

export function LogOutIcon() {
  return (
    <svg {...base}>
      <path d="M10 17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
      <path d="M14 12h8M17 9l3 3-3 3" />
    </svg>
  );
}

export function ViewIcon() {
  return (
    <svg {...base} strokeWidth={2.8}>
      <path d="M2.5 12s3.75-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.75 6.5-9.5 6.5S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.75" />
    </svg>
  );
}

export function EditIcon() {
  return (
    <svg {...base}>
      <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5 13-13.5z" />
    </svg>
  );
}

export function CopyIcon() {
  return (
    <svg {...base}>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg {...base} strokeWidth={2.8}>
      <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
      <path d="M5 17v3h14v-3" />
    </svg>
  );
}

export function ArchiveIcon() {
  return (
    <svg {...base}>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg {...base}>
      <path d="M10 6v12M14 6v12" />
    </svg>
  );
}

export function PlayIcon() {
  return (
    <svg {...base}>
      <path d="M9 7v10l8-5-8-5z" />
    </svg>
  );
}

export function CheckCircleIcon() {
  return (
    <svg {...base}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12 2.2 2.2 4.8-5" />
    </svg>
  );
}

export function XCircleIcon() {
  return (
    <svg {...base}>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </svg>
  );
}

export function ClockIcon() {
  return (
    <svg {...base}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

/** Liberar cupo: desvincular el dispositivo de la licencia. */
export function UnlinkIcon() {
  return (
    <svg {...base}>
      <path d="M10 7 8.6 8.4a4 4 0 1 0 5.7 5.7L16 13" />
      <path d="m14 11 1.4 1.4a4 4 0 0 1-5.7 5.7L8 17" />
      <path d="m15 9 4-4M4 20l3-3" />
    </svg>
  );
}
