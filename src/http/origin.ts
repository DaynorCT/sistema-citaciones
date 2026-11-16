import { adminError } from "./errors";

export const APP_ORIGIN_ENV_VAR = "APP_ORIGIN";
export const PUBLIC_ORIGIN_ENV_VAR = "PUBLIC_ORIGIN";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Reads the configured public origins. `APP_ORIGIN` is the origin of the admin
 * panel; `PUBLIC_ORIGIN` allows an additional published hostname. Both accept
 * a comma-separated list.
 */
export function parseConfiguredOrigins(
  env: Readonly<Record<string, string | undefined>>,
): string[] {
  const configured = [
    env[APP_ORIGIN_ENV_VAR],
    env[PUBLIC_ORIGIN_ENV_VAR],
  ];

  const origins = new Set<string>();
  for (const value of configured) {
    for (const candidate of (value ?? "").split(",")) {
      const trimmed = candidate.trim();
      if (!trimmed) continue;
      const normalized = normalizeOrigin(trimmed);
      if (normalized) origins.add(normalized);
    }
  }

  return [...origins];
}

export function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Same-origin defense for cookie authenticated mutations.
 *
 * The expected origin is the configured `APP_ORIGIN` (plus `PUBLIC_ORIGIN`).
 * When no origin is configured the Host header is used as a safe fallback.
 * A browser mutation is rejected when it declares a foreign origin, when it
 * declares cross-site or same-site fetch metadata without a verifiable
 * origin, or when the expected origin cannot be established at all.
 *
 * The defense never relies on a second readable token: cookie authentication
 * plus a JSON content type already blocks the cross-site form attack.
 */
export function assertSameOrigin(
  request: Request,
  allowedOrigins: readonly string[],
  options: SameOriginOptions = {},
): void {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return;

  const fetchSite = request.headers
    .get("sec-fetch-site")
    ?.trim()
    .toLowerCase();
  if (fetchSite === "cross-site") {
    throw adminError("CROSS_SITE_REQUEST");
  }

  const expected = resolveExpectedOrigins(request, allowedOrigins, options);
  const origin = request.headers.get("origin")?.trim();
  const referer = request.headers.get("referer")?.trim();

  if (origin) {
    const normalized = normalizeOrigin(origin);
    if (!normalized || !expected.includes(normalized)) {
      throw adminError("CROSS_SITE_REQUEST");
    }
    return;
  }

  if (referer) {
    const normalized = normalizeOrigin(referer);
    if (!normalized || !expected.includes(normalized)) {
      throw adminError("CROSS_SITE_REQUEST");
    }
    return;
  }

  if (expected.length === 0) {
    // The expected origin cannot be established: fail closed.
    throw adminError("CROSS_SITE_REQUEST");
  }

  if (fetchSite === "same-site") {
    // A sibling subdomain is not the same origin and could carry the cookie.
    throw adminError("CROSS_SITE_REQUEST");
  }
}

function resolveExpectedOrigins(
  request: Request,
  allowedOrigins: readonly string[],
  options: SameOriginOptions,
): string[] {
  if (allowedOrigins.length > 0) return [...allowedOrigins];

  // The Host header is attacker controlled, so it is never the authority of a
  // cookie authenticated mutation outside an explicit local development.
  if (!options.allowLocalHostFallback) return [];

  const localOrigin = deriveLocalHostOrigin(request);
  return localOrigin ? [localOrigin] : [];
}

export interface SameOriginOptions {
  /**
   * Allows the loopback `Host` fallback of an explicit local development.
   * It is never enabled in production.
   */
  allowLocalHostFallback?: boolean;
}

/**
 * Derives the origin of a loopback request from the Host header.
 *
 * Only a loopback host is accepted: a public host name would let an attacker
 * choose the authority of the request.
 */
export function deriveLocalHostOrigin(request: Request): string | null {
  const host = request.headers.get("host")?.trim();
  if (!host) return null;

  const hostname = readHostname(host);
  if (!isLoopbackHostname(hostname)) return null;

  const urlProtocol = new URL(request.url).protocol;
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  const protocol =
    urlProtocol === "https:"
      ? "https"
      : forwardedProto === "https" || forwardedProto === "http"
        ? forwardedProto
        : "http";

  return `${protocol}://${host}`;
}

function readHostname(host: string): string {
  if (host.startsWith("[")) {
    const end = host.indexOf("]");
    return end === -1 ? host : host.slice(1, end);
  }
  return host.split(":")[0] ?? "";
}

function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (normalized === "localhost" || normalized === "::1") return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(normalized);
}
