import { afterEach, describe, expect, it, vi } from "vitest";

import { handleAdminLogout, handleAdminMe } from "@/admin/auth-handlers";
import { adminSessions, auditLogs } from "@/db/schema";
import { AuditRepository } from "@/licensing/repositories";

import {
  adminRequest,
  createAdminFixture,
  errorCodeOf,
  login,
  loginCookie,
  TEST_ORIGIN,
  type AdminFixture,
} from "./fixture";

const ME_URL = "http://localhost:3000/api/v1/admin/auth/me";
const LOGOUT_URL = "http://localhost:3000/api/v1/admin/auth/logout";

describe("administrator session transactions", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
    vi.restoreAllMocks();
  });

  it("rotates the session, creates the new one and audits the login in one transaction", async () => {
    fixture = await createAdminFixture();

    const response = await login(fixture.runtime, fixture.admin.email);
    expect(response.status).toBe(200);

    const sessions = fixture.database.context.db
      .select()
      .from(adminSessions)
      .all();
    const events = fixture.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .filter((event) => event.action === "admin.login.succeeded");

    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.status).toBe("active");
    expect(events).toHaveLength(1);
  });

  it("rolls back the session creation when the audit of the login fails", async () => {
    fixture = await createAdminFixture();

    vi.spyOn(AuditRepository.prototype, "create").mockImplementation(() => {
      throw new Error("The audit store is unavailable.");
    });

    const response = await login(fixture.runtime, fixture.admin.email);

    expect(response.status).toBe(500);
    expect(await errorCodeOf(response)).toBe("INTERNAL_ERROR");
    expect(
      fixture.database.context.db.select().from(adminSessions).all(),
    ).toHaveLength(0);
  });

  it("keeps the previous session usable when the audit of the login fails", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    vi.spyOn(AuditRepository.prototype, "create").mockImplementation(() => {
      throw new Error("The audit store is unavailable.");
    });

    const response = await login(fixture.runtime, fixture.admin.email);
    expect(response.status).toBe(500);

    const me = await handleAdminMe(
      adminRequest(ME_URL, { cookie }),
      fixture.runtime,
    );
    expect(me.status).toBe(200);
  });

  it("rolls back the revocation when the audit of the logout fails", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    vi.spyOn(AuditRepository.prototype, "create").mockImplementation(() => {
      throw new Error("The audit store is unavailable.");
    });

    const response = await handleAdminLogout(
      adminRequest(LOGOUT_URL, { method: "POST", cookie, origin: TEST_ORIGIN }),
      fixture.runtime,
    );

    expect(response.status).toBe(500);
    expect(await errorCodeOf(response)).toBe("INTERNAL_ERROR");

    const me = await handleAdminMe(
      adminRequest(ME_URL, { cookie }),
      fixture.runtime,
    );
    expect(me.status).toBe(200);
    expect(
      fixture.database.context.db.select().from(adminSessions).get()?.status,
    ).toBe("active");
  });

  it("revokes the session and audits the logout in one transaction", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleAdminLogout(
      adminRequest(LOGOUT_URL, { method: "POST", cookie, origin: TEST_ORIGIN }),
      fixture.runtime,
    );

    expect(response.status).toBe(200);
    expect(
      fixture.database.context.db.select().from(adminSessions).get()?.status,
    ).toBe("revoked");

    const events = fixture.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .map((event) => event.action);
    expect(events).toContain("admin.logout");
  });
});
