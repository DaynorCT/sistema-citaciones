import { afterEach, describe, expect, it } from "vitest";

import {
  handleCreateCode,
  handleListCodes,
  handleRevokeCode,
} from "@/admin/code-handlers";
import { activationCodes, auditLogs } from "@/db/schema";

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

const CODES_URL = "http://localhost:3000/api/v1/admin/codes";

describe("admin activation codes API", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("shows the plaintext code exactly once and never in the list", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const created = await handleCreateCode(
      adminRequest(CODES_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { licenseId },
      }),
      fixture.runtime,
    );
    const body = (await created.json()) as {
      item: { id: string; status: string };
      code: string;
    };

    expect(created.status).toBe(201);
    expect(body.code).toMatch(/^SIDN-[A-HJ-NP-Z2-9]{4}(?:-[A-HJ-NP-Z2-9]{4}){3}$/);
    expect(body.item.status).toBe("available");

    const list = await handleListCodes(
      adminRequest(`${CODES_URL}?licenseId=${licenseId}`, { cookie }),
      fixture.runtime,
    );
    const listBody = (await list.json()) as {
      items: Record<string, unknown>[];
      page: { limit: number; count: number };
    };

    expect(list.status).toBe(200);
    expect(listBody.page.count).toBe(1);
    expect(listBody.items[0]).not.toHaveProperty("code");
    expect(JSON.stringify(listBody)).not.toContain(body.code);
    expect(JSON.stringify(listBody)).not.toContain("codeHash");

    const stored = fixture.database.context.db
      .select()
      .from(activationCodes)
      .get();
    expect(stored?.codeHash).not.toBe(body.code);
    expect(JSON.stringify(stored)).not.toContain(body.code);
  });

  it("requires an explicit confirmation to revoke a code", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);
    const { id } = createCodeFixture(fixture, licenseId);

    const withoutConfirmation = await handleRevokeCode(
      adminRequest(`${CODES_URL}/${id}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: {},
      }),
      fixture.runtime,
      id,
    );

    expect(withoutConfirmation.status).toBe(400);
    expect(await errorCodeOf(withoutConfirmation)).toBe(
      "CONFIRMATION_REQUIRED",
    );

    const stored = fixture.database.context.db
      .select()
      .from(activationCodes)
      .get();
    expect(stored?.status).toBe("available");

    const confirmed = await handleRevokeCode(
      adminRequest(`${CODES_URL}/${id}/revoke`, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { confirm: true },
      }),
      fixture.runtime,
      id,
    );
    const body = (await confirmed.json()) as { item: { status: string } };

    expect(confirmed.status).toBe(200);
    expect(body.item.status).toBe("revoked");

    const actions = fixture.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .map((event) => event.action);
    expect(actions).toContain("activation_code.revoked");
  });

  it("rejects a code for an unknown license", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleCreateCode(
      adminRequest(CODES_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { licenseId: "missing" },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(404);
    expect(await errorCodeOf(response)).toBe("LICENSE_NOT_FOUND");
  });

  it("forbids code writes to the auditor but allows the list", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.auditor.email);
    const teacherId = createTeacherFixture(fixture);
    const licenseId = createLicenseFixture(fixture, teacherId);

    const forbidden = await handleCreateCode(
      adminRequest(CODES_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { licenseId },
      }),
      fixture.runtime,
    );

    expect(forbidden.status).toBe(403);
    expect(await errorCodeOf(forbidden)).toBe("FORBIDDEN");

    const allowed = await handleListCodes(
      adminRequest(CODES_URL, { cookie }),
      fixture.runtime,
    );

    expect(allowed.status).toBe(200);
  });
});
