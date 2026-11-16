import { createHmac, randomBytes } from "node:crypto";

/** Name of the cookie that carries the opaque administrator session token. */
export const ADMIN_SESSION_COOKIE_NAME = "sidn_admin_session";

/** Fixed session lifetime: eight hours, without sliding renewal. */
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1_000;

export const ADMIN_SESSION_SECRET_ENV_VAR = "SIDN_ADMIN_SESSION_SECRET";

const SESSION_TOKEN_BYTES = 32;
const MINIMUM_SESSION_SECRET_BYTES = 32;

/**
 * Generates an opaque session token with 256 bits of entropy.
 * The plaintext only ever travels in the HttpOnly cookie.
 */
export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
}

export function assertSessionSecret(secret: string): void {
  if (Buffer.byteLength(secret, "utf8") < MINIMUM_SESSION_SECRET_BYTES) {
    throw new Error(
      `The administrator session secret must contain at least ${MINIMUM_SESSION_SECRET_BYTES} bytes.`,
    );
  }
}

/**
 * Hashes a session token with a keyed HMAC. Only the hash is persisted, so a
 * database disclosure does not expose usable session credentials.
 */
export function hashSessionToken(token: string, secret: string): string {
  assertSessionSecret(secret);
  return createHmac("sha256", secret)
    .update("admin-session")
    .update("\0")
    .update(token)
    .digest("base64url");
}

export interface SessionCookieOptions {
  secure: boolean;
  maxAgeSeconds: number;
}

/**
 * Builds the session cookie. The cookie is always HttpOnly, SameSite=Lax and
 * scoped to Path=/. It never carries a Domain attribute and only carries
 * Secure outside development.
 */
export function buildSessionCookie(
  token: string,
  options: SessionCookieOptions,
): string {
  return [
    `${ADMIN_SESSION_COOKIE_NAME}=${token}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
    ...(options.secure ? ["Secure"] : []),
  ].join("; ");
}

/** Builds the cookie that removes the session cookie from the browser. */
export function buildClearedSessionCookie(options: {
  secure: boolean;
}): string {
  return buildSessionCookie("", { ...options, maxAgeSeconds: 0 });
}

/** Reads the session token from the request cookie header. */
export function readSessionCookie(request: Request): string | null {
  return readSessionCookieHeader(request.headers.get("cookie"));
}

/**
 * Reads the session token from a raw cookie header.
 *
 * The server components of the panel receive the headers of the request
 * instead of a `Request`, so the parsing lives in a single place.
 */
export function readSessionCookieHeader(
  header: string | null | undefined,
): string | null {
  if (!header) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;

    const name = part.slice(0, separator).trim();
    if (name !== ADMIN_SESSION_COOKIE_NAME) continue;

    const raw = part.slice(separator + 1).trim();
    if (!raw) return null;
    try {
      return decodeURIComponent(raw);
    } catch {
      return null;
    }
  }

  return null;
}
