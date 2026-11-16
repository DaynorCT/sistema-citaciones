import { afterEach, describe, expect, it } from "vitest";

import { handleSuspendAdministrator } from "@/admin/administrator-handlers";
import { handleSuspendLicense } from "@/admin/license-handlers";
import { handlePatchTeacher } from "@/admin/teacher-handlers";
import { administrators, licenses, teachers } from "@/db/schema";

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

const TEACHERS_URL = "http://localhost:3000/api/v1/admin/teachers";
const LICENSES_URL = "http://localhost:3000/api/v1/admin/licenses";
const ADMINISTRATORS_URL =
  "http://localhost:3000/api/v1/admin/administrators";

describe("suspensions require an explicit confirmation", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("rejects a license suspension without a confirmation and accepts it with one", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const withoutConfirmation = await handleSuspendLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/suspend`, {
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
    expect(
      fixture.database.context.db.select().from(licenses).get()?.status,
    ).toBe("active");

    const falseConfirmation = await handleSuspendLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/suspend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: false },
      }),
      fixture.runtime,
      licenseId,
    );

    expect(falseConfirmation.status).toBe(400);
    expect(await errorCodeOf(falseConfirmation)).toBe("CONFIRMATION_REQUIRED");
    expect(
      fixture.database.context.db.select().from(licenses).get()?.status,
    ).toBe("active");

    const confirmed = await handleSuspendLicense(
      adminRequest(`${LICENSES_URL}/${licenseId}/suspend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      licenseId,
    );

    expect(confirmed.status).toBe(200);
    expect(
      fixture.database.context.db.select().from(licenses).get()?.status,
    ).toBe("suspended");
  });

  it("rejects an administrator suspension without a confirmation and accepts it with one", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.superAdmin.email);

    const withoutConfirmation = await handleSuspendAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.admin.id}/suspend`, {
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
    expect(
      fixture.database.context.db
        .select()
        .from(administrators)
        .all()
        .find((row) => row.id === fixture?.admin.id)?.status,
    ).toBe("active");

    const confirmed = await handleSuspendAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${fixture.admin.id}/suspend`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      fixture.admin.id,
    );

    expect(confirmed.status).toBe(200);
    expect(
      fixture.database.context.db
        .select()
        .from(administrators)
        .all()
        .find((row) => row.id === fixture?.admin.id)?.status,
    ).toBe("suspended");
  });

  it("rejects a teacher suspension without a confirmation and accepts it with one", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);

    const withoutConfirmation = await handlePatchTeacher(
      adminRequest(`${TEACHERS_URL}/${teacherId}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { status: "suspended" },
      }),
      fixture.runtime,
      teacherId,
    );

    expect(withoutConfirmation.status).toBe(400);
    expect(await errorCodeOf(withoutConfirmation)).toBe(
      "CONFIRMATION_REQUIRED",
    );
    expect(
      fixture.database.context.db.select().from(teachers).get()?.status,
    ).toBe("active");

    const falseConfirmation = await handlePatchTeacher(
      adminRequest(`${TEACHERS_URL}/${teacherId}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { status: "suspended", confirm: false },
      }),
      fixture.runtime,
      teacherId,
    );

    expect(falseConfirmation.status).toBe(400);
    expect(await errorCodeOf(falseConfirmation)).toBe("CONFIRMATION_REQUIRED");
    expect(
      fixture.database.context.db.select().from(teachers).get()?.status,
    ).toBe("active");

    const confirmed = await handlePatchTeacher(
      adminRequest(`${TEACHERS_URL}/${teacherId}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { status: "suspended", confirm: true },
      }),
      fixture.runtime,
      teacherId,
    );

    expect(confirmed.status).toBe(200);
    expect(
      fixture.database.context.db.select().from(teachers).get()?.status,
    ).toBe("suspended");
  });

  it("does not require a confirmation to reactivate a teacher", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);

    const suspended = await handlePatchTeacher(
      adminRequest(`${TEACHERS_URL}/${teacherId}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { status: "suspended", confirm: true },
      }),
      fixture.runtime,
      teacherId,
    );
    expect(suspended.status).toBe(200);

    const reactivated = await handlePatchTeacher(
      adminRequest(`${TEACHERS_URL}/${teacherId}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { status: "active" },
      }),
      fixture.runtime,
      teacherId,
    );

    expect(reactivated.status).toBe(200);
    expect(
      fixture.database.context.db.select().from(teachers).get()?.status,
    ).toBe("active");
  });

  it("does not require a confirmation for an ordinary teacher edit", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);

    const response = await handlePatchTeacher(
      adminRequest(`${TEACHERS_URL}/${teacherId}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { displayName: "María López Soto" },
      }),
      fixture.runtime,
      teacherId,
    );

    expect(response.status).toBe(200);
    expect(
      fixture.database.context.db.select().from(teachers).get()?.displayName,
    ).toBe("María López Soto");
  });
});
