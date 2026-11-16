import { afterEach, describe, expect, it } from "vitest";

import {
  handleCreateLicense,
  handleExtendLicense,
  handleGetLicense,
  handleListLicenses,
  handlePatchLicense,
  handleReactivateLicense,
  handleRevokeLicense,
  handleSuspendLicense,
} from "@/admin/license-handlers";
import { auditLogs, licenses } from "@/db/schema";

import {
  adminRequest,
  createAdminFixture,
  createLicenseFixture,
  createTeacherFixture,
  errorCodeOf,
  loginCookie,
  TEST_ORIGIN,
  type AdminFixture,
} from "./fixture";

const LICENSES_URL = "http://localhost:3000/api/v1/admin/licenses";

describe("admin licenses API", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("creates a license with the documented defaults and audits it", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);

    const response = await handleCreateLicense(
      adminRequest(LICENSES_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { teacherId },
      }),
      fixture.runtime,
    );
    const body = (await response.json()) as {
      item: {
        id: string;
        status: string;
        version: number;
        maxDevices: number;
        offlineGraceHours: number;
        endsAt: string;
      };
    };

    expect(response.status).toBe(201);
    expect(body.item.status).toBe("active");
    expect(body.item.version).toBe(1);
    expect(body.item.maxDevices).toBe(1);
    expect(body.item.offlineGraceHours).toBe(72);
    expect(body.item.endsAt).toBe("2027-11-13T12:00:00.000Z");

    const events = fixture.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .map((event) => event.action);
    expect(events).toContain("license.created");
  });

  it("rejects a license for an unknown teacher", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleCreateLicense(
      adminRequest(LICENSES_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { teacherId: "missing" },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(404);
    expect(await errorCodeOf(response)).toBe("TEACHER_NOT_FOUND");
  });

  it("lists and reads a license detail with its teacher", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const list = await handleListLicenses(
      adminRequest(`${LICENSES_URL}?status=active`, { cookie }),
      fixture.runtime,
    );
    const listBody = (await list.json()) as {
      items: { id: string }[];
      page: { limit: number; count: number; hasMore: boolean };
    };

    expect(list.status).toBe(200);
    expect(listBody.items.map((item) => item.id)).toContain(licenseId);
    expect(listBody.page.limit).toBe(50);

    const detail = await handleGetLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}`, { cookie }),
      fixture.runtime,
      licenseId,
    );
    const detailBody = (await detail.json()) as {
      item: { id: string; teacher: { id: string; displayName: string } };
    };

    expect(detail.status).toBe(200);
    expect(detailBody.item.id).toBe(licenseId);
    expect(detailBody.item.teacher.id).toBe(teacherId);
  });

  it("updates the license policy and increments the version", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const response = await handlePatchLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { maxDevices: 3 },
      }),
      fixture.runtime,
      licenseId,
    );
    const body = (await response.json()) as {
      item: { maxDevices: number; version: number };
    };

    expect(response.status).toBe(200);
    expect(body.item.maxDevices).toBe(3);
    expect(body.item.version).toBe(2);

    const stored = fixture.database.context.db
      .select()
      .from(licenses)
      .get();
    expect(stored?.maxDevices).toBe(3);
    expect(stored?.version).toBe(2);
  });

  it("suspends and reactivates a license", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const suspended = await handleSuspendLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/suspend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      licenseId,
    );
    const suspendedBody = (await suspended.json()) as {
      item: { status: string; version: number };
    };

    expect(suspended.status).toBe(200);
    expect(suspendedBody.item.status).toBe("suspended");
    expect(suspendedBody.item.version).toBe(2);

    const reactivated = await handleReactivateLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/reactivate`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
      }),
      fixture.runtime,
      licenseId,
    );
    const reactivatedBody = (await reactivated.json()) as {
      item: { status: string; version: number };
    };

    expect(reactivated.status).toBe(200);
    expect(reactivatedBody.item.status).toBe("active");
    expect(reactivatedBody.item.version).toBe(3);
  });

  it("requires an explicit confirmation to revoke a license", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const withoutConfirmation = await handleRevokeLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {},
      }),
      fixture.runtime,
      licenseId,
    );

    expect(withoutConfirmation.status).toBe(400);
    expect(await errorCodeOf(withoutConfirmation)).toBe(
      "CONFIRMATION_REQUIRED",
    );

    const stored = fixture.database.context.db.select().from(licenses).get();
    expect(stored?.status).toBe("active");
    expect(stored?.version).toBe(1);

    const confirmed = await handleRevokeLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      licenseId,
    );
    const confirmedBody = (await confirmed.json()) as {
      item: { status: string; version: number };
    };

    expect(confirmed.status).toBe(200);
    expect(confirmedBody.item.status).toBe("revoked");
    expect(confirmedBody.item.version).toBe(2);

    const actions = fixture.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .map((event) => event.action);
    expect(actions).toContain("license.revoked");
  });

  it("extends a license with a later end date", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const response = await handleExtendLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/extend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { endsAt: "2028-01-01T00:00:00.000Z" },
      }),
      fixture.runtime,
      licenseId,
    );
    const body = (await response.json()) as {
      item: { endsAt: string; version: number };
    };

    expect(response.status).toBe(200);
    expect(body.item.endsAt).toBe("2028-01-01T00:00:00.000Z");
    expect(body.item.version).toBe(2);
  });

  it("rejects an extension to an earlier date", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const response = await handleExtendLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/extend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { endsAt: "2026-02-01T00:00:00.000Z" },
      }),
      fixture.runtime,
      licenseId,
    );

    expect(response.status).toBe(400);
    expect(await errorCodeOf(response)).toBe("INVALID_LICENSE_EXTENSION");
  });

  it("forbids license writes to the auditor", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.auditor.email);
    const teacherId = createTeacherFixture(fixture);

    const response = await handleCreateLicense(
      adminRequest(LICENSES_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { teacherId },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(403);
    expect(await errorCodeOf(response)).toBe("FORBIDDEN");
  });
});
