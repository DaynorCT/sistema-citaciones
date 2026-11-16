import { afterEach, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";

import {
  handleCreateAdministrator,
  handleListAdministrators,
  handleRevokeAdministratorSessions,
  handleSuspendAdministrator,
  handleUpdateAdministrator,
} from "@/admin/administrator-handlers";
import { handleAdminMe } from "@/admin/auth-handlers";
import { administrators, auditLogs } from "@/db/schema";

import {
  adminRequest,
  createAdminFixture,
  errorCodeOf,
  login,
  loginCookie,
  TEST_ADMIN_PASSWORD,
  TEST_ORIGIN,
  type AdminFixture,
} from "./fixture";

const ADMINISTRATORS_URL =
  "http://localhost:3000/api/v1/admin/administrators";

describe("admin administrators API", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("creates an administrator with an Argon2id hash that is never returned", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleCreateAdministrator(
      adminRequest(ADMINISTRATORS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {
          email: "new-admin@example.com",
          name: "Nuevo Administrador",
          password: TEST_ADMIN_PASSWORD,
          role: "admin",
        },
      }),
      fixture.runtime,
    );
    const body = (await response.json()) as {
      item: { id: string; email: string; role: string };
    };

    expect(response.status).toBe(201);
    expect(body.item.role).toBe("admin");
    expect(JSON.stringify(body)).not.toContain("passwordHash");
    expect(JSON.stringify(body)).not.toContain("$argon2id$");

    const stored = fixture.database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.email, "new-admin@example.com"))
      .get();
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored?.passwordHash).not.toContain(TEST_ADMIN_PASSWORD);

    const loginResponse = await login(
      fixture.runtime,
      "new-admin@example.com",
      TEST_ADMIN_PASSWORD,
    );
    expect(loginResponse.status).toBe(200);
  });

  it("lists the administrators without their password hashes", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleListAdministrators(
      adminRequest(ADMINISTRATORS_URL, { cookie }),
      fixture.runtime,
    );
    const body = (await response.json()) as {
      items: Record<string, unknown>[];
      page: { limit: number; count: number };
    };

    expect(response.status).toBe(200);
    expect(body.page.count).toBe(3);
    expect(JSON.stringify(body)).not.toContain("passwordHash");
    expect(JSON.stringify(body)).not.toContain("$argon2id$");
  });

  it("forbids an administrator from managing any administrator", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const list = await handleListAdministrators(
      adminRequest(ADMINISTRATORS_URL, { cookie }),
      fixture.runtime,
    );
    expect(list.status).toBe(403);
    expect(await errorCodeOf(list)).toBe("FORBIDDEN");

    const suspend = await handleSuspendAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.superAdmin.id}/suspend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
      }),
      fixture.runtime,
      fixture.superAdmin.id,
    );
    expect(suspend.status).toBe(403);
    expect(await errorCodeOf(suspend)).toBe("FORBIDDEN");

    const stored = fixture.database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.id, fixture.superAdmin.id))
      .get();
    expect(stored?.status).toBe("active");
  });

  it("forbids an auditor from managing the administrators", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.auditor.email);

    const response = await handleCreateAdministrator(
      adminRequest(ADMINISTRATORS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {
          email: "new-admin@example.com",
          name: "Nuevo",
          password: TEST_ADMIN_PASSWORD,
        },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(403);
    expect(await errorCodeOf(response)).toBe("FORBIDDEN");
  });

  it("blocks a super administrator from modifying their own account", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleUpdateAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.superAdmin.id}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { name: "Super Administrador Renombrado" },
      }),
      fixture.runtime,
      fixture.superAdmin.id,
    );

    expect(response.status).toBe(409);
    expect(await errorCodeOf(response)).toBe("CANNOT_MODIFY_SELF");

    const stored = fixture.database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.id, fixture.superAdmin.id))
      .get();
    expect(stored?.status).toBe("active");
    expect(stored?.name).toBe("Super Administrador");
  });

  it("keeps at least one active super administrator", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleSuspendAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.superAdmin.id}/suspend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      fixture.superAdmin.id,
    );

    expect(response.status).toBe(409);
    expect(await errorCodeOf(response)).toBe("LAST_SUPER_ADMIN");

    const stored = fixture.database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.id, fixture.superAdmin.id))
      .get();
    expect(stored?.status).toBe("active");
  });

  it("refuses to demote itself before the super administrator invariant", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleUpdateAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.superAdmin.id}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { role: "admin" },
      }),
      fixture.runtime,
      fixture.superAdmin.id,
    );

    expect(response.status).toBe(409);
    expect(await errorCodeOf(response)).toBe("CANNOT_MODIFY_SELF");

    const stored = fixture.database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.id, fixture.superAdmin.id))
      .get();
    expect(stored?.role).toBe("super_admin");
  });

  it("refuses to suspend itself before the super administrator invariant", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleUpdateAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.superAdmin.id}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { status: "suspended", confirm: true },
      }),
      fixture.runtime,
      fixture.superAdmin.id,
    );

    expect(response.status).toBe(409);
    expect(await errorCodeOf(response)).toBe("CANNOT_MODIFY_SELF");

    const stored = fixture.database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.id, fixture.superAdmin.id))
      .get();
    expect(stored?.status).toBe("active");
    expect(stored?.role).toBe("super_admin");
  });

  it("suspends another administrator and revokes its sessions", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);
    const targetCookie = await loginCookie(
      fixture.runtime,
      fixture.admin.email,
    );

    const response = await handleSuspendAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.admin.id}/suspend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      fixture.admin.id,
    );
    const body = (await response.json()) as { item: { status: string } };

    expect(response.status).toBe(200);
    expect(body.item.status).toBe("suspended");

    const actions = fixture.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .map((event) => event.action);
    expect(actions).toContain("administrator.suspended");

    const me = await handleAdminMe(
      adminRequest("http://localhost:3000/api/v1/admin/auth/me", {
        cookie: targetCookie,
      }),
      fixture.runtime,
    );
    expect(me.status).toBe(401);

    const stored = fixture.database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.id, fixture.admin.id))
      .get();
    expect(stored?.status).toBe("suspended");
  });

  it("revokes the sessions of an administrator with an explicit confirmation", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);
    await loginCookie(fixture.runtime, fixture.admin.email);

    const withoutConfirmation = await handleRevokeAdministratorSessions(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.admin.id}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {},
      }),
      fixture.runtime,
      fixture.admin.id,
    );

    expect(withoutConfirmation.status).toBe(400);
    expect(await errorCodeOf(withoutConfirmation)).toBe(
      "CONFIRMATION_REQUIRED",
    );

    const confirmed = await handleRevokeAdministratorSessions(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.admin.id}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      fixture.admin.id,
    );
    const body = (await confirmed.json()) as { revokedSessions: number };

    expect(confirmed.status).toBe(200);
    expect(body.revokedSessions).toBe(1);
  });

  it("rejects a malformed email when creating an administrator", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleCreateAdministrator(
      adminRequest(ADMINISTRATORS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {
          email: "not-an-email",
          name: "Nuevo Administrador",
          password: "A strong admin password 2025!",
        },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(400);
    expect(await errorCodeOf(response)).toBe("VALIDATION_ERROR");
    expect(
      fixture.database.context.db.select().from(administrators).all(),
    ).toHaveLength(3);
  });

  it("rejects a short password when creating an administrator", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleCreateAdministrator(
      adminRequest(ADMINISTRATORS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {
          email: "nuevo@example.com",
          name: "Nuevo Administrador",
          password: "short",
        },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(400);
    expect(await errorCodeOf(response)).toBe("VALIDATION_ERROR");
    expect(
      fixture.database.context.db.select().from(administrators).all(),
    ).toHaveLength(3);
  });

  it("rejects a short password when the password of an administrator is reset", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleUpdateAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.admin.id}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { password: "short" },
      }),
      fixture.runtime,
      fixture.admin.id,
    );

    expect(response.status).toBe(400);
    expect(await errorCodeOf(response)).toBe("VALIDATION_ERROR");

    // The rejected reset did not change the credential.
    const stillValid = await login(
      fixture.runtime,
      fixture.admin.email,
      TEST_ADMIN_PASSWORD,
    );
    expect(stillValid.status).toBe(200);
  });

  it("changes the role of an administrator", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const response = await handleUpdateAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.auditor.id}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { role: "admin" },
      }),
      fixture.runtime,
      fixture.auditor.id,
    );
    const body = (await response.json()) as { item: { role: string } };

    expect(response.status).toBe(200);
    expect(body.item.role).toBe("admin");
  });

  it("revokes every active session of an administrator when its password is reset", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);
    const targetCookie = await loginCookie(
      fixture.runtime,
      fixture.admin.email,
    );

    const me = await handleAdminMe(
      adminRequest("http://localhost:3000/api/v1/admin/auth/me", {
        cookie: targetCookie,
      }),
      fixture.runtime,
    );
    expect(me.status).toBe(200);

    const response = await handleUpdateAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.admin.id}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { password: "Another strong admin password 2026!" },
      }),
      fixture.runtime,
      fixture.admin.id,
    );

    expect(response.status).toBe(200);

    const afterReset = await handleAdminMe(
      adminRequest("http://localhost:3000/api/v1/admin/auth/me", {
        cookie: targetCookie,
      }),
      fixture.runtime,
    );
    expect(afterReset.status).toBe(401);
    expect(await errorCodeOf(afterReset)).toBe("UNAUTHENTICATED");

    const actions = fixture.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .map((event) => event.action);
    expect(actions).toContain("administrator.updated");
  });
});
