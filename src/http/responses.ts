import type { PageInfo, PageRequest } from "./query";

/**
 * Safe response headers shared by every admin API response.
 *
 * The admin API never serves HTML, never caches and never allows framing.
 */
export const SAFE_RESPONSE_HEADERS: Readonly<Record<string, string>> = {
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

export interface JsonResponseOptions {
  status?: number;
  headers?: Record<string, string>;
}

export function jsonResponse(
  body: unknown,
  options: JsonResponseOptions = {},
): Response {
  const headers = new Headers(SAFE_RESPONSE_HEADERS);
  for (const [name, value] of Object.entries(options.headers ?? {})) {
    headers.set(name, value);
  }

  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers,
  });
}

/** Response of a bounded list endpoint. */
export function listResponse<T>(
  items: T[],
  page: PageRequest,
  hasMore: boolean,
): Response {
  const info: PageInfo = {
    limit: page.limit,
    offset: page.offset,
    count: items.length,
    hasMore,
  };

  return jsonResponse({ items, page: info });
}
