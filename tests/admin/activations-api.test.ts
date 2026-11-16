import { afterEach, describe, expect, it } from "vitest";

import {
  handleListActivations,
  handleReleaseActivation,
  handleRevokeActivation,
} from "@/admin/activation-handlers";
import { activations, auditLogs, licenses } from "@/db/schema";

import {
  adminRequest,
  createActivationFixture,
  createAdminFixture,
  createLicenseFixture,
  createTeacherFixture,
  errorCodeOf,
  loginCookie,
  TEST_ORIGIN,
  type AdminFixture,
} from "./fixture";

const ACTIVATIONS_URL = "http://localhost:3000/api/v1/admin/activations";

describe("admin activations API", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("lists device activations without any hash or raw token", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);
    const activationId = createActivationFixture(
      fixture,
      licenseId,
      teacherId,
    );

    const response = await handleListActivations(
      adminRequest(ACTIVATIONS_URL, { cookie }),
      fixture.runtime,
    );
    const body = (await response.json()) as {
      items: Record<string, unknown>[];
      page: { limit: number; count: number };
    };

    expect(response.status).toBe(200);
    expect(body.page.count).toBe(1);
    expect(body.items[0]?.id).toBe(activationId);
    expect(body.items[0]?.deviceName).toBe("Samsung A54");

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("deviceIdHash");
    expect(serialized).not.toContain("accessTokenHash");
    expect(serialized).not.toContain("device_id_hash");
    expect(serialized).not.toContain("access_token_hash");
  });

  it("requires an explicit confirmation to revoke or release a device", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);
    const activationId = createActivationFixture(
      fixture,
      licenseId,
      teacherId,
    );

    const revokeWithoutConfirmation = await handleRevokeActivation(
      adminRequest(`${ACTIVATIONS_URL}/${activationId}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {},
      }),
      fixture.runtime,
      activationId,
    );

    expect(revokeWithoutConfirmation.status).toBe(400);
    expect(await errorCodeOf(revokeWithoutConfirmation)).toBe(
      "CONFIRMATION_REQUIRED",
    );

    const releaseWithoutConfirmation = await handleReleaseActivation(
      adminRequest(`${ACTIVATIONS_URL}/${activationId}/release`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {},
      }),
      fixture.runtime,
      activationId,
    );

    expect(releaseWithoutConfirmation.status).toBe(400);
    expect(await errorCodeOf(releaseWithoutConfirmation)).toBe(
      "CONFIRMATION_REQUIRED",
    );

    const stored = fixture.database.context.db.select().from(activations).get();
    expect(stored?.status).toBe("active");

    const revoked = await handleRevokeActivation(
      adminRequest(`${ACTIVATIONS_URL}/${activationId}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      activationId,
    );
    const body = (await revoked.json()) as { item: { status: string } };

    expect(revoked.status).toBe(200);
    expect(body.item.status).toBe("revoked");

    const actions = fixture.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .map((event) => event.action);
    expect(actions).toContain("activation.revoked");
  });

  it("increments the license version when a device is revoked", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);
    const activationId = createActivationFixture(
      fixture,
      licenseId,
      teacherId,
    );

    const before = fixture.database.context.db
      .select()
      .from(licenses)
      .get();
    expect(before?.version).toBe(2);

    await handleRevokeActivation(
      adminRequest(`${ACTIVATIONS_URL}/${activationId}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      activationId,
    );

    const after = fixture.database.context.db.select().from(licenses).get();
    expect(after?.version).toBe(3);
  });

  it("releases a device so that it can be linked again", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);
    const activationId = createActivationFixture(
      fixture,
      licenseId,
      teacherId,
    );

    const response = await handleReleaseActivation(
      adminRequest(`${ACTIVATIONS_URL}/${activationId}/release`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      activationId,
    );
    const body = (await response.json()) as { item: { status: string } };

    expect(response.status).toBe(200);
    expect(body.item.status).toBe("released");
  });

  it("forbids device writes to the auditor", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.auditor.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);
    const activationId = createActivationFixture(
      fixture,
      licenseId,
      teacherId,
    );

    const response = await handleRevokeActivation(
      adminRequest(`${ACTIVATIONS_URL}/${activationId}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      activationId,
    );

    expect(response.status).toBe(403);
    expect(await errorCodeOf(response)).toBe("FORBIDDEN");
  });
});
