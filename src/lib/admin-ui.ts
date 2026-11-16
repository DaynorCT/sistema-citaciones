/**
 * Pure helpers of the SIDN admin panel.
 *
 * Everything here is deterministic and free of React, so the panel copy, the
 * status semantics, the navigation rules and the confirmation payloads can be
 * verified without a DOM.
 */

import {
  AdminApiError,
  type AdminRoleName,
  type ConfirmedTransition,
} from "@/lib/admin-api";
export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

export interface StatusDescriptor {
  /** Readable label. The status is never communicated by color alone. */
  label: string;
  tone: StatusTone;
  /** Short explanation shown next to the pill. */
  hint: string;
}

const UNKNOWN_STATUS: StatusDescriptor = {
  label: "Desconocido",
  tone: "neutral",
  hint: "El estado informado por el servidor no es reconocido.",
};

const LICENSE_STATUS: Record<string, StatusDescriptor> = {
  active: {
    label: "Activa",
    tone: "success",
    hint: "La licencia habilita el acceso de la app.",
  },
  suspended: {
    label: "Suspendida",
    tone: "warning",
    hint: "El acceso queda bloqueado hasta la reactivación.",
  },
  revoked: {
    label: "Revocada",
    tone: "danger",
    hint: "El acceso queda bloqueado de forma permanente.",
  },
  expired: {
    label: "Vencida",
    tone: "neutral",
    hint: "La vigencia de la licencia terminó.",
  },
};

const TEACHER_STATUS: Record<string, StatusDescriptor> = {
  active: {
    label: "Activo",
    tone: "success",
    hint: "El docente puede recibir licencias.",
  },
  suspended: {
    label: "Suspendido",
    tone: "warning",
    hint: "El docente no puede recibir nuevas licencias.",
  },
};

const CODE_STATUS: Record<string, StatusDescriptor> = {
  available: {
    label: "Sin canjear",
    tone: "info",
    hint: "El código todavía se puede canjear en un dispositivo.",
  },
  redeemed: {
    label: "Canjeado",
    tone: "neutral",
    hint: "El código ya habilitó un dispositivo.",
  },
  revoked: {
    label: "Revocado",
    tone: "danger",
    hint: "El código no se puede canjear.",
  },
  expired: {
    label: "Vencido",
    tone: "neutral",
    hint: "El código pasó su fecha de expiración.",
  },
};

const ACTIVATION_STATUS: Record<string, StatusDescriptor> = {
  active: {
    label: "Activado",
    tone: "success",
    hint: "El dispositivo conserva el acceso.",
  },
  revoked: {
    label: "Revocado",
    tone: "danger",
    hint: "El acceso del dispositivo queda bloqueado.",
  },
  released: {
    label: "Liberado",
    tone: "info",
    hint: "El cupo quedó libre y el dispositivo puede vincularse de nuevo.",
  },
  expired: {
    label: "Vencido",
    tone: "neutral",
    hint: "La licencia del dispositivo venció.",
  },
};

const ADMINISTRATOR_STATUS: Record<string, StatusDescriptor> = {
  active: {
    label: "Activo",
    tone: "success",
    hint: "La cuenta puede iniciar sesión.",
  },
  suspended: {
    label: "Suspendido",
    tone: "warning",
    hint: "La cuenta no puede iniciar sesión y sus sesiones fueron revocadas.",
  },
};

function lookup(
  table: Record<string, StatusDescriptor>,
  status: string | null | undefined,
): StatusDescriptor {
  if (!status) return UNKNOWN_STATUS;
  return table[status] ?? { ...UNKNOWN_STATUS, label: status };
}

export function describeLicenseStatus(
  status: string | null | undefined,
): StatusDescriptor {
  return lookup(LICENSE_STATUS, status);
}

export function describeTeacherStatus(
  status: string | null | undefined,
): StatusDescriptor {
  return lookup(TEACHER_STATUS, status);
}

export function describeCodeStatus(
  status: string | null | undefined,
): StatusDescriptor {
  return lookup(CODE_STATUS, status);
}

export function describeActivationStatus(
  status: string | null | undefined,
): StatusDescriptor {
  return lookup(ACTIVATION_STATUS, status);
}

export function describeAdministratorStatus(
  status: string | null | undefined,
): StatusDescriptor {
  return lookup(ADMINISTRATOR_STATUS, status);
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: "Super administrador",
  admin: "Administración",
  auditor: "Auditoría",
};

export function describeRole(role: string | null | undefined): string {
  if (!role) return "Rol desconocido";
  return ROLE_LABELS[role] ?? role;
}

export interface NavItem {
  href: string;
  label: string;
  description: string;
  /** Only a super administrator sees and reaches this section. */
  requiresSuperAdmin?: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/admin",
    label: "Resumen",
    description: "Estado general del servicio de licencias.",
  },
  {
    href: "/admin/docentes",
    label: "Docentes",
    description: "Identidades de los docentes registrados.",
  },
  {
    href: "/admin/licencias",
    label: "Licencias",
    description: "Vigencia, estado y política de dispositivos.",
  },
  {
    href: "/admin/codigos",
    label: "Códigos",
    description: "Códigos de activación de un solo uso.",
  },
  {
    href: "/admin/dispositivos",
    label: "Dispositivos",
    description: "Activaciones vinculadas a una licencia.",
  },
  {
    href: "/admin/auditoria",
    label: "Auditoría",
    description: "Historial de acciones del panel.",
  },
  {
    href: "/admin/administradores",
    label: "Administradores",
    description: "Cuentas con acceso al panel.",
    requiresSuperAdmin: true,
  },
];

/** Navigation entries visible for the given role. */
export function visibleNavItems(role: string | null | undefined): NavItem[] {
  return NAV_ITEMS.filter(
    (item) => !item.requiresSuperAdmin || role === "super_admin",
  );
}

/** True when the role may reach the administrator management section. */
export function canManageAdministrators(
  role: string | null | undefined,
): boolean {
  return role === "super_admin";
}

/**
 * Payload of a destructive transition. The API rejects the request without
 * an explicit confirmation.
 */
export function confirmationPayload(): ConfirmedTransition {
  return { confirm: true };
}

export type PanelAction =
  | "teacher.create"
  | "teacher.update"
  | "teacher.suspend"
  | "teacher.reactivate"
  | "license.create"
  | "license.suspend"
  | "license.reactivate"
  | "license.revoke"
  | "license.extend"
  | "license.policy"
  | "code.create"
  | "code.revoke"
  | "device.revoke"
  | "device.release"
  | "administrator.create"
  | "administrator.update"
  | "administrator.suspend"
  | "administrator.revokeSessions";

const CONFIRMED_ACTIONS: readonly PanelAction[] = [
  "teacher.suspend",
  "license.suspend",
  "license.revoke",
  "code.revoke",
  "device.revoke",
  "device.release",
  "administrator.suspend",
  "administrator.revokeSessions",
];

/** True when the action needs an explicit confirmation dialog. */
export function requiresConfirmation(action: PanelAction): boolean {
  return CONFIRMED_ACTIONS.includes(action);
}

export const DEFAULT_PAGE_LIMIT = 25;

export interface PageState {
  limit: number;
  offset: number;
  hasMore: boolean;
  count: number;
}

/** Offset of the previous page, or null when the list already starts. */
export function previousOffset(offset: number): number | null {
  if (offset <= 0) return null;
  return Math.max(0, offset - DEFAULT_PAGE_LIMIT);
}

/** Offset of the next page, or null when the list is exhausted. */
export function nextOffset(state: PageState): number | null {
  if (!state.hasMore) return null;
  return state.offset + state.limit;
}

/** Readable summary of the rows currently displayed. */
export function pageSummary(state: PageState): string {
  if (state.count === 0) return "No hay registros en esta página.";
  const first = state.offset + 1;
  const last = state.offset + state.count;
  return `Mostrando ${first}–${last} (${state.count} registros de esta página).`;
}

const DATE_FORMAT = new Intl.DateTimeFormat("es", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("es", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  hour12: false,
});

const NUMBER_FORMAT = new Intl.NumberFormat("es");

/** Formats an ISO date as `13 nov 2027`. Invalid values render a dash. */
export function formatDate(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "—";
  return DATE_FORMAT.format(date);
}

/** Formats an ISO date and time as `13 nov 2027, 12:00`. */
export function formatDateTime(value: string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "—";
  return `${DATE_TIME_FORMAT.format(date)} UTC`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return NUMBER_FORMAT.format(value);
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Human summary of the device policy of a license. */
export function describeLicensePolicy(
  maxDevices: number,
  offlineGraceHours: number,
): string {
  const devices =
    maxDevices === 1 ? "1 dispositivo" : `${formatNumber(maxDevices)} dispositivos`;
  const grace =
    offlineGraceHours === 0
      ? "sin gracia offline"
      : `${formatNumber(offlineGraceHours)} h de gracia offline`;
  return `${devices} · ${grace}`;
}

/** Human summary of the validity window of a license. */
export function describeValidity(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
): string {
  return `${formatDate(startsAt)} → ${formatDate(endsAt)}`;
}

/** True when the given instant is already in the past. */
export function isPast(value: string | null | undefined, now: Date): boolean {
  const date = parseDate(value);
  if (!date) return false;
  return date.getTime() < now.getTime();
}

/**
 * Safe message for an error raised by the panel. API errors already carry a
 * safe Spanish message; anything else becomes a generic one.
 */
export function describeError(error: unknown): string {
  if (error instanceof AdminApiError) return error.message;
  if (error instanceof Error && error.message) {
    return "Ocurrió un error inesperado. Inténtalo de nuevo.";
  }
  return "Ocurrió un error inesperado. Inténtalo de nuevo.";
}

/** True when the failure is a missing or expired session. */
export function isSessionExpired(error: unknown): boolean {
  return error instanceof AdminApiError && error.isUnauthenticated;
}

/** URL of the login screen, used when a session expires in the browser. */
export const LOGIN_PATH = "/admin/login";

/** Builds the query string of a list request from the panel filters. */
export function listQuery(
  filters: Record<string, string | number | undefined | null>,
): Record<string, string | number | undefined | null> {
  const query: Record<string, string | number | undefined | null> = {
    limit: DEFAULT_PAGE_LIMIT,
  };
  for (const [name, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === "") continue;
    query[name] = value;
  }
  return query;
}
