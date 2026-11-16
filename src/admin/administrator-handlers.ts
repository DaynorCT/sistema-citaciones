import { randomUUID } from "node:crypto";

import { AdministratorRepository } from "@/auth/administrator-repository";
import { hashPassword } from "@/auth/password";
import { ADMIN_ROLES, type AdminRole } from "@/auth/roles";
import { AdminSessionService } from "@/auth/session-service";
import { adminError } from "@/http/errors";
import { requirePermission, requireSession, type AuthenticatedAdmin } from "@/http/guard";
import { readOptionalJsonBody } from "@/http/json";
import { parsePagination } from "@/http/query";
import { jsonResponse, listResponse } from "@/http/responses";
import { AuditRepository } from "@/licensing/repositories";
import { inImmediateTransaction } from "@/licensing/transaction";

import { runAdminRequest } from "./runner";
import type { AdminRuntime } from "./runtime";
import { serializeAdministrator } from "./serializers";
import {
  optionalEmail,
  optionalEnum,
  optionalPassword,
  optionalString,
  requireConfirmation,
  requiredPassword,
  requiredString,
} from "./validation";

const ADMINISTRATOR_STATUSES = ["active", "suspended"] as const;

/** Lists the administrators of the panel. */
export async function handleListAdministrators(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "administrators:read");

    const page = parsePagination(new URL(request.url));
    const rows = new AdministratorRepository(runtime.context.db).list({
      limit: page.limit + 1,
      offset: page.offset,
    });

    return listResponse(
      rows.slice(0, page.limit).map(serializeAdministrator),
      page,
      rows.length > page.limit,
    );
  });
}

/** Creates an administrator with an Argon2id password hash. */
export async function handleCreateAdministrator(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "administrators:write");

    const body = await readOptionalJsonBody(request);
    // The email and the password use the same contract as the login: the
    // values are validated before anything is written.
    const email = optionalEmail(body, "email");
    if (!email) throw adminError("VALIDATION_ERROR", { field: "email" });
    const name = requiredString(body, "name", { maxLength: 200 });
    const role = optionalEnum<AdminRole>(body, "role", ADMIN_ROLES) ?? "admin";
    const password = requiredPassword(body, "password");

    const administrators = new AdministratorRepository(runtime.context.db);
    if (administrators.findByEmail(email)) {
      throw adminError("CONFLICT", { field: "email" });
    }

    const passwordHash = await hashPassword(password);
    const created = inImmediateTransaction(runtime.context, () => {
      const administrator = administrators.create({
        id: randomUUID(),
        email,
        name,
        passwordHash,
        role,
        status: "active",
      });
      new AuditRepository(runtime.context.db).create({
        id: randomUUID(),
        actorType: "admin",
        actorId: auth.administrator.id,
        action: "administrator.created",
        entityType: "administrator",
        entityId: administrator.id,
        metadata: { email: administrator.email, role: administrator.role },
      });
      return administrator;
    });

    return jsonResponse(
      { item: serializeAdministrator(created) },
      { status: 201 },
    );
  });
}

/** Updates the name, role, status or password of an administrator. */
export async function handleUpdateAdministrator(
  request: Request,
  runtime: AdminRuntime,
  administratorId?: string,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "administrators:write");

    const body = await readOptionalJsonBody(request);
    const id = administratorId ?? requiredString(body, "id", { maxLength: 100 });

    const name = optionalString(body, "name", { maxLength: 200 });
    const role = optionalEnum<AdminRole>(body, "role", ADMIN_ROLES);
    const status = optionalEnum(body, "status", ADMINISTRATOR_STATUSES);
    const password = optionalPassword(body, "password");

    if (
      name === undefined &&
      role === undefined &&
      status === undefined &&
      password === undefined
    ) {
      throw adminError("VALIDATION_ERROR", { reason: "empty_patch" });
    }

    // A suspension blocks the access of the account and revokes its
    // sessions, so it requires an explicit confirmation.
    if (status === "suspended") {
      requireConfirmation(body);
    }

    const administrators = new AdministratorRepository(runtime.context.db);
    const target = administrators.findById(id);
    if (!target) throw adminError("ADMINISTRATOR_NOT_FOUND");

    const demotesSuperAdmin = role !== undefined && role !== "super_admin";
    const suspendsSuperAdmin = status === "suspended";
    const losesSuperAdmin =
      target.role === "super_admin" &&
      target.status === "active" &&
      (demotesSuperAdmin || suspendsSuperAdmin);

    const passwordHash =
      password === undefined ? undefined : await hashPassword(password);

    const updated = inImmediateTransaction(runtime.context, () => {
      // The self-management rule is evaluated first: the answer never
      // depends on the number of super administrators.
      assertCanManageAdministrator(auth, target);
      // The invariant is evaluated under the write lock, before the change.
      assertSuperAdminInvariant(runtime, target.id, losesSuperAdmin);

      const administrator = administrators.update(id, {
        ...(name !== undefined ? { name } : {}),
        ...(role !== undefined ? { role } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(passwordHash !== undefined ? { passwordHash } : {}),
      })!;

      assertActiveSuperAdminRemains(runtime);

      new AuditRepository(runtime.context.db).create({
        id: randomUUID(),
        actorType: "admin",
        actorId: auth.administrator.id,
        action: "administrator.updated",
        entityType: "administrator",
        entityId: administrator.id,
        metadata: {
          ...(role !== undefined ? { role: administrator.role } : {}),
          ...(status !== undefined ? { status: administrator.status } : {}),
          ...(passwordHash !== undefined ? { passwordReset: true } : {}),
        },
      });

      if (status === "suspended" || passwordHash !== undefined) {
        // A suspended account loses every session and a password reset
        // invalidates the sessions that were opened with the old password.
        revokeSessions(runtime, administrator.id);
      }

      return administrator;
    });

    return jsonResponse({ item: serializeAdministrator(updated) });
  });
}

/** Suspends an administrator and revokes its sessions. */
export async function handleSuspendAdministrator(
  request: Request,
  runtime: AdminRuntime,
  administratorId?: string,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "administrators:write");

    const body = await readOptionalJsonBody(request);
    // A suspension blocks the access of the account and revokes its
    // sessions, so it requires an explicit confirmation.
    requireConfirmation(body);
    const id = administratorId ?? requiredString(body, "id", { maxLength: 100 });

    const administrators = new AdministratorRepository(runtime.context.db);
    const target = administrators.findById(id);
    if (!target) throw adminError("ADMINISTRATOR_NOT_FOUND");

    if (target.status === "suspended") {
      throw adminError("CONFLICT", { reason: "already_suspended" });
    }

    const updated = inImmediateTransaction(runtime.context, () => {
      // The invariant is evaluated under the write lock, before the change.
      assertSuperAdminInvariant(
        runtime,
        target.id,
        target.role === "super_admin" && target.status === "active",
      );
      assertCanManageAdministrator(auth, target);

      const administrator = administrators.update(id, {
        status: "suspended",
      })!;
      assertActiveSuperAdminRemains(runtime);
      new AuditRepository(runtime.context.db).create({
        id: randomUUID(),
        actorType: "admin",
        actorId: auth.administrator.id,
        action: "administrator.suspended",
        entityType: "administrator",
        entityId: administrator.id,
        metadata: { previousStatus: target.status },
      });
      revokeSessions(runtime, administrator.id);
      return administrator;
    });

    return jsonResponse({ item: serializeAdministrator(updated) });
  });
}

/** Revokes every active session of an administrator. */
export async function handleRevokeAdministratorSessions(
  request: Request,
  runtime: AdminRuntime,
  administratorId?: string,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "administrators:write");

    const body = await readOptionalJsonBody(request);
    requireConfirmation(body);
    const id = administratorId ?? requiredString(body, "id", { maxLength: 100 });

    const administrators = new AdministratorRepository(runtime.context.db);
    const target = administrators.findById(id);
    if (!target) throw adminError("ADMINISTRATOR_NOT_FOUND");

    assertCanManageAdministrator(auth, target);

    const revokedSessions = inImmediateTransaction(runtime.context, () => {
      const count = revokeSessions(runtime, target.id);
      new AuditRepository(runtime.context.db).create({
        id: randomUUID(),
        actorType: "admin",
        actorId: auth.administrator.id,
        action: "administrator.sessions_revoked",
        entityType: "administrator",
        entityId: target.id,
        metadata: { revokedSessions: count },
      });
      return count;
    });

    return jsonResponse({ ok: true, revokedSessions });
  });
}

/**
 * An administrator cannot manage another administrator without the
 * `administrators:write` permission, cannot manage a super administrator
 * without being one, and cannot manage their own account.
 */
function assertCanManageAdministrator(
  auth: AuthenticatedAdmin,
  target: { id: string; role: string },
): void {
  if (target.id === auth.administrator.id) {
    throw adminError("CANNOT_MODIFY_SELF");
  }
  if (target.role === "super_admin" && auth.role !== "super_admin") {
    throw adminError("FORBIDDEN");
  }
}

/**
 * The panel must always keep one active super administrator.
 *
 * The check runs inside the transaction, before the change, so the decision
 * is taken under the SQLite write lock and the operation is rejected when it
 * would remove the last active super administrator.
 */
function assertSuperAdminInvariant(
  runtime: AdminRuntime,
  targetId: string,
  losesSuperAdmin: boolean,
): void {
  if (!losesSuperAdmin) return;

  const administrators = new AdministratorRepository(runtime.context.db);
  if (administrators.countActiveSuperAdmins(targetId) === 0) {
    throw adminError("LAST_SUPER_ADMIN");
  }
}

/**
 * Post-condition of the administrator changes: the panel must always keep one
 * active super administrator.
 */
export function assertActiveSuperAdminRemains(runtime: AdminRuntime): void {
  const administrators = new AdministratorRepository(runtime.context.db);
  if (administrators.countActiveSuperAdmins() === 0) {
    throw adminError("LAST_SUPER_ADMIN");
  }
}

function revokeSessions(runtime: AdminRuntime, administratorId: string): number {
  return new AdminSessionService(runtime.context, {
    sessionSecret: runtime.sessionSecret,
    now: runtime.now,
  }).revokeAllForAdministrator(administratorId);
}
