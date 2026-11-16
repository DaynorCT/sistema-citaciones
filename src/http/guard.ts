import type { Administrator, AdminSession } from "@/db/schema";
import {
  isAdminRole,
  permissionsForRole,
  type AdminPermission,
  type AdminRole,
} from "@/auth/roles";
import { readSessionCookie } from "@/auth/session";
import { AdminSessionService } from "@/auth/session-service";

import type { AdminRuntime } from "@/admin/runtime";

import { adminError } from "./errors";

export interface AuthenticatedAdmin {
  administrator: Administrator;
  session: AdminSession;
  role: AdminRole;
  permissions: readonly AdminPermission[];
}

/**
 * Resolves the administrator session of a request.
 *
 * Only the cookie is accepted: there is no bearer token and no client side
 * session storage. Expired, revoked and suspended accounts get no access.
 */
export async function requireSession(
  request: Request,
  runtime: AdminRuntime,
): Promise<AuthenticatedAdmin> {
  const token = readSessionCookie(request);
  if (!token) throw adminError("UNAUTHENTICATED");

  const sessions = new AdminSessionService(runtime.context, {
    sessionSecret: runtime.sessionSecret,
    now: runtime.now,
  });
  const resolution = sessions.resolve(token);

  if (!resolution.ok) {
    if (resolution.reason === "administrator_inactive") {
      throw adminError("ACCOUNT_SUSPENDED");
    }
    if (resolution.reason === "expired") {
      throw adminError("SESSION_EXPIRED");
    }
    throw adminError("UNAUTHENTICATED");
  }

  const role = resolution.administrator.role;
  if (!isAdminRole(role)) throw adminError("FORBIDDEN");

  return {
    administrator: resolution.administrator,
    session: resolution.session,
    role,
    permissions: permissionsForRole(role),
  };
}

/** Requires one capability from the permission matrix. */
export function requirePermission(
  auth: AuthenticatedAdmin,
  permission: AdminPermission,
): void {
  if (!auth.permissions.includes(permission)) {
    throw adminError("FORBIDDEN");
  }
}

/** Requires one of the given roles. */
export function requireRole(
  auth: AuthenticatedAdmin,
  ...roles: AdminRole[]
): void {
  if (!roles.includes(auth.role)) {
    throw adminError("FORBIDDEN");
  }
}
