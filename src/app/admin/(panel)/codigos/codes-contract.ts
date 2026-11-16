/**
 * Pure helpers of the activation-codes section.
 *
 * The module has no React and no DOM access, so filters, form parsing and
 * the bounded license directory can be verified without a browser. The API
 * remains authoritative for permissions, license state and code validity.
 */

import type {
  ActivationCodeStatus,
  License,
  ListResult,
} from "@/lib/admin-api";
import { DEFAULT_PAGE_LIMIT } from "@/lib/admin-ui";

/** Status filters offered by the codes list. */
export const CODE_STATUS_FILTERS: readonly {
  value: "" | ActivationCodeStatus;
  label: string;
}[] = [
  { value: "", label: "Todos" },
  { value: "available", label: "Sin canjear" },
  { value: "redeemed", label: "Canjeados" },
  { value: "revoked", label: "Revocados" },
  { value: "expired", label: "Vencidos" },
];

/** Longest license identifier accepted by the admin API. */
export const MAX_LICENSE_ID_LENGTH = 100;

/** Result of parsing a form: a value or a readable Spanish message. */
export type FormResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export interface CodeListFilters {
  status: "" | ActivationCodeStatus;
  licenseId?: string;
  offset: number;
  limit?: number;
}

export interface CodeListQuery {
  limit: number;
  offset: number;
  status?: ActivationCodeStatus;
  licenseId?: string;
}

/**
 * Reads the status filter of the URL. Unknown values are ignored instead of
 * being sent to the API, which would reject the request.
 */
export function parseCodeStatusFilter(
  value: string | null | undefined,
): "" | ActivationCodeStatus {
  if (!value) return "";
  const found = CODE_STATUS_FILTERS.find((filter) => filter.value === value);
  return found?.value ?? "";
}

/**
 * Reads the license filter of the URL. Empty or oversized values are
 * ignored instead of being sent to the API.
 */
export function parseLicenseIdFilter(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_LICENSE_ID_LENGTH) return undefined;
  return trimmed;
}

/** Builds the query of the codes list request. */
export function buildCodeListQuery(filters: CodeListFilters): CodeListQuery {
  const query: CodeListQuery = {
    limit: filters.limit ?? DEFAULT_PAGE_LIMIT,
    offset: Math.max(0, filters.offset),
  };
  if (filters.status) query.status = filters.status;
  if (filters.licenseId) query.licenseId = filters.licenseId;
  return query;
}

export interface CreateCodeInput {
  licenseId: string;
  expiresAt?: string;
}

/**
 * Reads the create-code form. An empty expiry delegates the default of 30
 * days to the API; an explicit expiry must be a valid future date.
 */
export function parseCreateCodeForm(
  values: Record<string, string | undefined>,
  now: Date = new Date(),
): FormResult<CreateCodeInput> {
  const licenseId = (values.licenseId ?? "").trim();
  if (!licenseId) {
    return { ok: false, error: "Selecciona la licencia del código." };
  }
  if (licenseId.length > MAX_LICENSE_ID_LENGTH) {
    return { ok: false, error: "La licencia seleccionada no es válida." };
  }

  const expiresAtRaw = (values.expiresAt ?? "").trim();
  if (!expiresAtRaw) {
    return { ok: true, value: { licenseId } };
  }

  const expiresAt = toIsoDate(expiresAtRaw);
  if (!expiresAt) {
    return { ok: false, error: "La fecha de expiración no es válida." };
  }
  if (Date.parse(expiresAt) <= now.getTime()) {
    return {
      ok: false,
      error: "La fecha de expiración debe ser posterior al momento actual.",
    };
  }

  return { ok: true, value: { licenseId, expiresAt } };
}

/** Converts a `YYYY-MM-DD` field into an ISO instant, or null when invalid. */
function toIsoDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const iso = `${value}T00:00:00.000Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  if (date.toISOString().slice(0, 10) !== value) return null;
  return iso;
}

/** Licenses loaded by the panel to filter codes and choose their owner. */
export const LICENSE_DIRECTORY_PAGE_LIMIT = 100;
export const LICENSE_DIRECTORY_MAX_PAGES = 10;

export interface LicenseDirectory {
  licenses: License[];
  /** True when the API still has licenses outside the loaded pages. */
  hasMore: boolean;
}

export type ListLicensesFn = (params: {
  limit: number;
  offset: number;
}) => Promise<ListResult<License>>;

/**
 * Loads the licenses used by the code form and license filter. The walk is
 * bounded so the screen does not turn into an unbounded directory request.
 */
export async function loadLicenseDirectory(
  listLicenses: ListLicensesFn,
  maxPages: number = LICENSE_DIRECTORY_MAX_PAGES,
): Promise<LicenseDirectory> {
  const licenses: License[] = [];
  let hasMore = false;
  const pages = Math.max(1, maxPages);

  for (let page = 0; page < pages; page += 1) {
    const result = await listLicenses({
      limit: LICENSE_DIRECTORY_PAGE_LIMIT,
      offset: page * LICENSE_DIRECTORY_PAGE_LIMIT,
    });
    licenses.push(...result.items);
    hasMore = result.page.hasMore;
    if (!hasMore) break;
  }

  return { licenses, hasMore };
}
