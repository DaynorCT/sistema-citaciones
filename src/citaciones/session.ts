import { createHmac, randomBytes } from "node:crypto";

export const SESSION_COOKIE_NAME = "citaciones_session";
export const SESSION_TTL_MS = 8 * 60 * 60 * 1_000;
export const SESSION_SECRET_ENV_VAR = "CITACIONES_SESSION_SECRET";

const SESSION_TOKEN_BYTES = 32;
const MINIMUM_SECRET_BYTES = 32;

export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
}

export function assertSessionSecret(secret: string): void {
  if (Buffer.byteLength(secret, "utf8") < MINIMUM_SECRET_BYTES) {
    throw new Error(
      `CITACIONES_SESSION_SECRET must contain at least ${MINIMUM_SECRET_BYTES} bytes.`,
    );
  }
}

export function hashSessionToken(token: string, secret: string): string {
  assertSessionSecret(secret);
  return createHmac("sha256", secret)
    .update("citaciones-session")
    .update("\0")
    .update(token)
    .digest("base64url");
}

export interface SessionCookieOptions {
  secure: boolean;
  maxAgeSeconds: number;
}

export function buildSessionCookie(
  token: string,
  options: SessionCookieOptions,
): string {
  return [
    `${SESSION_COOKIE_NAME}=${token}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
    ...(options.secure ? ["Secure"] : []),
  ].join("; ");
}

export function buildClearedSessionCookie(options: { secure: boolean }): string {
  return buildSessionCookie("", { ...options, maxAgeSeconds: 0 });
}

export function readSessionCookie(request: Request): string | null {
  return readSessionCookieHeader(request.headers.get("cookie"));
}

export function readSessionCookieHeader(
  header: string | null | undefined,
): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    if (name !== SESSION_COOKIE_NAME) continue;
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
