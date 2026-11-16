import { afterEach, describe, expect, it } from "vitest";

import { handleListAuditLogs } from "@/admin/audit-handlers";
import { handleDashboard } from "@/admin/dashboard-handlers";
import { handleCreateTeacher } from "@/admin/teacher-handlers";

import {
  adminRequest,
  createAdminFixture,
  createCodeFixture,
  createLicenseFixture,
  createTeacherFixture,
  errorCodeOf,
  loginCookie,
  TEST_ORIGIN,
  type AdminFixture,
} from "./fixture";

const AUDIT_URL = "http://localhost:3000/api/v1/admin/audit-logs";
const DASHBOARD_URL = "http://localhost:3000/api/v1/admin/dashboard";

describe("admin audit and dashboard API", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("lists the audit history with filters and pagination", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    await handleCreateTeacher(
      adminRequest("http://localhost:3000/api/v1/admin/teachers", {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { externalId: "teacher-1", displayName: "María" },
      }),
      fixture.runtime,
    );

    const response = await handleListAuditLogs(
      adminRequest(`${AUDIT_URL}?action=teacher.created`, { cookie }),
      fixture.runtime,
    );
    const body = (await response.json()) as {
      items: { action: string; entityType: string; metadata: unknown }[];
      page: { limit: number; count: number };
    };

    expect(response.status).toBe(200);
    expect(body.page.count).toBe(1);
    expect(body.items[0]?.action).toBe("teacher.created");
    expect(body.items[0]?.entityType).toBe("teacher");
    expect(body.items[0]?.metadata).toBeTypeOf("object");
  });

  it("bounds the audit pagination", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleListAuditLogs(
      adminRequest(`${AUDIT_URL}?limit=5000`, { cookie }),
      fixture.runtime,
    );
    const body = (await response.json()) as { page: { limit: number } };

    expect(response.status).toBe(200);
    expect(body.page.limit).toBe(100);
  });

  it("rejects an unknown filter value", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleListAuditLogs(
      adminRequest(`${AUDIT_URL}?actorType=root`, { cookie }),
      fixture.runtime,
    );

    expect(response.status).toBe(400);
    expect(await errorCodeOf(response)).toBe("VALIDATION_ERROR");
  });

  it("returns only aggregate counts in the dashboard", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);
    createCodeFixture(fixture, licenseId);

    const response = await handleDashboard(
      adminRequest(DASHBOARD_URL, { cookie }),
      fixture.runtime,
    );
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      teachers: { total: 1 },
      licenses: { total: 1, active: 1, suspended: 0, revoked: 0, expired: 0 },
      codes: { total: 1, available: 1, redeemed: 0, revoked: 0, expired: 0 },
      activations: { total: 0, active: 0, revoked: 0, released: 0, expired: 0 },
    });
    expect(body.audit).toMatchObject({ events: expect.any(Number) });
    expect(typeof body.generatedAt).toBe("string");

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(teacherId);
    expect(serialized).not.toContain("displayName");
    expect(serialized).not.toContain("email");
  });

  it("forbids the dashboard without a session", async () => {
    fixture = await createAdminFixture();

    const response = await handleDashboard(
      adminRequest(DASHBOARD_URL),
      fixture.runtime,
    );

    expect(response.status).toBe(401);
    expect(await errorCodeOf(response)).toBe("UNAUTHENTICATED");
  });
});
