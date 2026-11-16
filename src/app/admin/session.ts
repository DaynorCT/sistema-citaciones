import { headers } from "next/headers";

import { isAdminRole, permissionsForRole } from "@/auth/roles";
import {
  ADMIN_SESSION_SECRET_ENV_VAR,
  readSessionCookieHeader,
} from "@/auth/session";
import { AdminSessionService } from "@/auth/session-service";
import { getDatabase, type DatabaseContext } from "@/db/client";
import type { SessionResult } from "@/lib/admin-api";

/**
 * Resolves the administrator session of the incoming request.
 *
 * The panel never reads the session token: the browser never sees it. The
 * session is resolved directly against the local SQLite session service with
 * the cookie of the request and the configured session secret.
 *
 * The resolution never performs an HTTP request. The host headers of the
 * request are attacker controlled values, so deriving a target URL from them
 * would turn the panel into an SSRF vector and would forward the session
 * cookie to another origin.
 */
export async function resolveServerSession(): Promise<SessionResult | null> {
  const headerStore = await headers();
  return resolveSessionFromCookie(headerStore.get("cookie"), {
    context: getDatabase(),
    sessionSecret: process.env[ADMIN_SESSION_SECRET_ENV_VAR],
  });
}

/**
 * Resolves a session cookie against the local session service.
 *
 * The function fails closed: a missing cookie, a missing secret, an expired
 * or revoked session and any unexpected failure answer with `null`, so the
 * visitor is treated as anonymous.
 */
export function resolveSessionFromCookie(
  cookieHeader: string | null | undefined,
  dependencies: {
    context: DatabaseContext;
    sessionSecret: string | undefined;
  },
): SessionResult | null {
  const token = readSessionCookieHeader(cookieHeader);
  if (!token) return null;

  const sessionSecret = dependencies.sessionSecret?.trim();
  if (!sessionSecret) return null;

  try {
    const sessions = new AdminSessionService(dependencies.context, {
      sessionSecret,
    });
    const resolution = sessions.resolve(token);
    if (!resolution.ok) return null;

    const { administrator, session } = resolution;
    if (!isAdminRole(administrator.role)) return null;

    return {
      administrator: {
        id: administrator.id,
        email: administrator.email,
        name: administrator.name,
        role: administrator.role,
        status: administrator.status === "suspended" ? "suspended" : "active",
        createdAt: administrator.createdAt?.toISOString() ?? null,
        updatedAt: administrator.updatedAt?.toISOString() ?? null,
      },
      permissions: [...permissionsForRole(administrator.role)],
      session: {
        id: session.id,
        expiresAt: session.expiresAt.toISOString(),
      },
    };
  } catch {
    return null;
  }
}
