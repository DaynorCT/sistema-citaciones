/**
 * Pure helpers of the licenses section.
 *
 * The module has no React and no DOM access, so the filters, the form parsing
 * and the available actions can be verified without a browser. The API stays
 * authoritative: these helpers only avoid sending a request that the API
 * would reject with a generic message.
 */

import type {
  LicenseStatus,
  ListResult,
  Teacher,
} from "@/lib/admin-api";
import { DEFAULT_PAGE_LIMIT } from "@/lib/admin-ui";

/** Status filters offered by the licenses list. */
export const LICENSE_STATUS_FILTERS: readonly {
  value: "" | LicenseStatus;
  label: string;
}[] = [
  { value: "", label: "Todas" },
  { value: "active", label: "Activas" },
  { value: "suspended", label: "Suspendidas" },
  { value: "revoked", label: "Revocadas" },
  { value: "expired", label: "Vencidas" },
];

/** Longest teacher identifier accepted by the admin API. */
export const MAX_TEACHER_ID_LENGTH = 100;

export const MIN_MAX_DEVICES = 1;
export const MAX_MAX_DEVICES = 1_000;
export const MIN_OFFLINE_GRACE_HOURS = 0;
export const MAX_OFFLINE_GRACE_HOURS = 8_760;
export const DEFAULT_MAX_DEVICES = 1;
export const DEFAULT_OFFLINE_GRACE_HOURS = 72;
export const DEFAULT_VALIDITY_DAYS = 365;

const DAY_MS = 86_400_000;

/** Result of a form parsing: a value or a readable Spanish message. */
export type FormResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export interface LicenseListFilters {
  status: "" | LicenseStatus;
  teacherId?: string;
  offset: number;
  limit?: number;
}

export interface LicenseListQuery {
  limit: number;
  offset: number;
  status?: LicenseStatus;
  teacherId?: string;
}

/**
 * Reads the status filter of the URL. An unknown value is ignored instead of
 * being sent to the API, which would reject it.
 */
export function parseLicenseStatusFilter(
  value: string | null | undefined,
): "" | LicenseStatus {
  if (!value) return "";
  const found = LICENSE_STATUS_FILTERS.find((filter) => filter.value === value);
  return found ? found.value : "";
}

/**
 * Reads the teacher filter of the URL. An empty or oversized value is
 * ignored instead of being sent to the API.
 */
export function parseTeacherIdFilter(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_TEACHER_ID_LENGTH) return undefined;
  return trimmed;
}

/** Builds the query of the licenses list request. */
export function buildLicenseListQuery(
  filters: LicenseListFilters,
): LicenseListQuery {
  const query: LicenseListQuery = {
    limit: filters.limit ?? DEFAULT_PAGE_LIMIT,
    offset: Math.max(0, filters.offset),
  };
  if (filters.status) query.status = filters.status;
  if (filters.teacherId) query.teacherId = filters.teacherId;
  return query;
}

/** Converts a `YYYY-MM-DD` field into an ISO instant, or null when invalid. */
export function toIsoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const iso = `${trimmed}T00:00:00.000Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  if (date.toISOString().slice(0, 10) !== trimmed) return null;
  return iso;
}

/** Reads a `YYYY-MM-DD` instant as the value of a date input. */
export function toDateInputValue(
  value: string | null | undefined,
): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

/**
 * Suggests the new end date of a license: the default validity added to the
 * current one, exactly like the default of the API.
 */
export function suggestExtendedEnd(
  currentEndsAt: string | null | undefined,
  from: Date = new Date(),
): string {
  const base = currentEndsAt ? new Date(currentEndsAt) : from;
  const start = Number.isNaN(base.getTime()) ? from : base;
  const end = new Date(start.getTime() + DEFAULT_VALIDITY_DAYS * DAY_MS);
  return end.toISOString().slice(0, 10);
}

function parseIntegerField(
  value: string | null | undefined,
  min: number,
  max: number,
): number | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

export interface CreateLicenseInput {
  teacherId: string;
  startsAt?: string;
  endsAt?: string;
  maxDevices: number;
  offlineGraceHours: number;
}

/**
 * Reads the create-license form. Empty optional fields fall back to the
 * defaults of the API: one device and 72 hours of offline grace.
 */
export function parseCreateLicenseForm(
  values: Record<string, string | undefined>,
): FormResult<CreateLicenseInput> {
  const teacherId = (values.teacherId ?? "").trim();
  if (!teacherId) {
    return { ok: false, error: "Selecciona el docente de la licencia." };
  }
  if (teacherId.length > MAX_TEACHER_ID_LENGTH) {
    return { ok: false, error: "El docente seleccionado no es válido." };
  }

  const startsAtRaw = (values.startsAt ?? "").trim();
  const endsAtRaw = (values.endsAt ?? "").trim();

  let startsAt: string | undefined;
  if (startsAtRaw) {
    const parsed = toIsoDate(startsAtRaw);
    if (!parsed) {
      return { ok: false, error: "La fecha de inicio no es válida." };
    }
    startsAt = parsed;
  }

  let endsAt: string | undefined;
  if (endsAtRaw) {
    const parsed = toIsoDate(endsAtRaw);
    if (!parsed) {
      return { ok: false, error: "La fecha de fin no es válida." };
    }
    endsAt = parsed;
  }

  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
    return {
      ok: false,
      error: "La fecha de fin debe ser posterior a la fecha de inicio.",
    };
  }

  const maxDevices = parseIntegerField(
    values.maxDevices,
    MIN_MAX_DEVICES,
    MAX_MAX_DEVICES,
  );
  if (
    (values.maxDevices ?? "").trim() !== "" &&
    maxDevices === null
  ) {
    return {
      ok: false,
      error:
        "El máximo de dispositivos debe ser un número entero entre 1 y 1000.",
    };
  }

  const offlineGraceHours = parseIntegerField(
    values.offlineGraceHours,
    MIN_OFFLINE_GRACE_HOURS,
    MAX_OFFLINE_GRACE_HOURS,
  );
  if (
    (values.offlineGraceHours ?? "").trim() !== "" &&
    offlineGraceHours === null
  ) {
    return {
      ok: false,
      error:
        "Las horas de gracia offline deben ser un número entero entre 0 y 8760.",
    };
  }

  return {
    ok: true,
    value: {
      teacherId,
      ...(startsAt ? { startsAt } : {}),
      ...(endsAt ? { endsAt } : {}),
      maxDevices: maxDevices ?? DEFAULT_MAX_DEVICES,
      offlineGraceHours: offlineGraceHours ?? DEFAULT_OFFLINE_GRACE_HOURS,
    },
  };
}

export interface LicensePolicyInput {
  maxDevices: number;
  offlineGraceHours: number;
}

/** Reads the device-policy form of the license detail. */
export function parsePolicyForm(
  values: Record<string, string | undefined>,
): FormResult<LicensePolicyInput> {
  const maxDevices = parseIntegerField(
    values.maxDevices,
    MIN_MAX_DEVICES,
    MAX_MAX_DEVICES,
  );
  if (maxDevices === null) {
    return {
      ok: false,
      error:
        "El máximo de dispositivos debe ser un número entero entre 1 y 1000.",
    };
  }

  const offlineGraceHours = parseIntegerField(
    values.offlineGraceHours,
    MIN_OFFLINE_GRACE_HOURS,
    MAX_OFFLINE_GRACE_HOURS,
  );
  if (offlineGraceHours === null) {
    return {
      ok: false,
      error:
        "Las horas de gracia offline deben ser un número entero entre 0 y 8760.",
    };
  }

  return { ok: true, value: { maxDevices, offlineGraceHours } };
}

/**
 * Reads the extend form. The API only accepts an end date later than the
 * current one, so the same rule is checked before the request.
 */
export function parseExtendForm(
  values: Record<string, string | undefined>,
  currentEndsAt: string | null | undefined,
): FormResult<{ endsAt: string }> {
  const raw = (values.endsAt ?? "").trim();
  if (!raw) {
    return { ok: false, error: "Indica la nueva fecha de fin de la licencia." };
  }

  const endsAt = toIsoDate(raw);
  if (!endsAt) {
    return { ok: false, error: "La nueva fecha de fin no es válida." };
  }

  const current = currentEndsAt ? Date.parse(currentEndsAt) : Number.NaN;
  if (!Number.isNaN(current) && Date.parse(endsAt) <= current) {
    return {
      ok: false,
      error: "La nueva fecha de fin debe ser posterior a la vigencia actual.",
    };
  }

  return { ok: true, value: { endsAt } };
}

/** Transitions that the panel offers for a license in a given status. */
export type LicenseAction = "suspend" | "reactivate" | "extend" | "revoke";

/**
 * Actions that the API accepts for the current status of the license. A
 * revoked license does not accept any transition.
 */
export function availableLicenseActions(
  status: LicenseStatus | null | undefined,
): LicenseAction[] {
  switch (status) {
    case "active":
      return ["suspend", "extend", "revoke"];
    case "suspended":
      return ["reactivate", "extend", "revoke"];
    case "expired":
      return ["extend", "revoke"];
    default:
      return [];
  }
}

/** Teachers loaded by the panel to name the licenses and filter them. */
export const TEACHER_DIRECTORY_PAGE_LIMIT = 100;
export const TEACHER_DIRECTORY_MAX_PAGES = 3;

export interface TeacherDirectory {
  teachers: Teacher[];
  /** True when the API still has teachers outside the loaded pages. */
  hasMore: boolean;
}

export type ListTeachersFn = (params: {
  limit: number;
  offset: number;
}) => Promise<ListResult<Teacher>>;

/**
 * Loads the teachers used to name the licenses, to filter them and to pick
 * the owner of a new license. The load is bounded: the panel never walks the
 * whole directory.
 */
export async function loadTeacherDirectory(
  listTeachers: ListTeachersFn,
  maxPages: number = TEACHER_DIRECTORY_MAX_PAGES,
): Promise<TeacherDirectory> {
  const teachers: Teacher[] = [];
  let hasMore = false;
  const pages = Math.max(1, maxPages);

  for (let page = 0; page < pages; page += 1) {
    const result = await listTeachers({
      limit: TEACHER_DIRECTORY_PAGE_LIMIT,
      offset: page * TEACHER_DIRECTORY_PAGE_LIMIT,
    });
    teachers.push(...result.items);
    hasMore = result.page.hasMore;
    if (!hasMore) break;
  }

  return { teachers, hasMore };
}

/** Index of the teachers by identifier. */
export function indexTeachers(
  teachers: readonly Teacher[],
): Map<string, Teacher> {
  const index = new Map<string, Teacher>();
  for (const teacher of teachers) index.set(teacher.id, teacher);
  return index;
}
