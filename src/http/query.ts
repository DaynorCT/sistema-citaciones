import { adminError } from "./errors";

export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 100;
export const MAX_PAGE_OFFSET = 10_000;

export interface PageRequest {
  limit: number;
  offset: number;
}

export interface PageInfo {
  limit: number;
  offset: number;
  count: number;
  hasMore: boolean;
}

/**
 * Parses the pagination parameters of a list request. The limit is always
 * bounded so that a single request can never ask for an unbounded result set.
 */
export function parsePagination(url: URL): PageRequest {
  const rawLimit = url.searchParams.get("limit");
  const rawOffset = url.searchParams.get("offset");

  let limit = DEFAULT_PAGE_LIMIT;
  let offset = 0;

  if (rawLimit !== null && rawLimit !== "") {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw adminError("VALIDATION_ERROR", { field: "limit" });
    }
    limit = Math.min(parsed, MAX_PAGE_LIMIT);
  }

  if (rawOffset !== null && rawOffset !== "") {
    const parsed = Number(rawOffset);
    if (!Number.isInteger(parsed) || parsed < 0) {
      throw adminError("VALIDATION_ERROR", { field: "offset" });
    }
    offset = Math.min(parsed, MAX_PAGE_OFFSET);
  }

  return { limit, offset };
}

/** Reads an optional filter value and rejects unknown values. */
export function parseOptionalFilter(
  url: URL,
  name: string,
  allowed: readonly string[],
): string | undefined {
  const value = url.searchParams.get(name);
  if (value === null || value === "") return undefined;
  if (!allowed.includes(value)) {
    throw adminError("VALIDATION_ERROR", { field: name });
  }
  return value;
}
