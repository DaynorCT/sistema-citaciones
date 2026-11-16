import { afterEach, describe, expect, it, vi } from "vitest";

import { handleCreateTeacher } from "@/admin/teacher-handlers";
import { handleListTeachers } from "@/admin/teacher-handlers";
import { AdminSessionService } from "@/auth/session-service";
import { ADMIN_SESSION_COOKIE_NAME } from "@/auth/session";
import { teachers } from "@/db/schema";
import { TeacherService } from "@/licensing/teacher-service";

import {
  adminRequest,
  createAdminFixture,
  errorCodeOf,
  loginCookie,
  TEST_ORIGIN,
  TEST_SESSION_SECRET,
  type AdminFixture,
} from "./fixture";

const TEACHERS_URL = "http://localhost:3000/api/v1/admin/teachers";

describe("admin API security boundaries", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
    vi.restoreAllMocks();
  });

  it("rejects a cross-site mutation and does not change the data", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleCreateTeacher(
      adminRequest(TEACHERS_URL, {
        method: "POST",
        cookie,
        origin: "https://evil.example.com",
        body: { externalId: "teacher-1", displayName: "María" },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(403);
    expect(await errorCodeOf(response)).toBe("CROSS_SITE_REQUEST");
    expect(
      fixture.database.context.db.select().from(teachers).all(),
    ).toHaveLength(0);
  });

  it("rejects a cross-site fetch metadata request without an origin", async () => {    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleCreateTeacher(
      adminRequest(TEACHERS_URL, {
        method: "POST",
        cookie,
        origin: null,
        headers: { "sec-fetch-site": "cross-site" },
        body: { externalId: "teacher-1", displayName: "María" },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(403);
    expect(await errorCodeOf(response)).toBe("CROSS_SITE_REQUEST");
  });

  it("rejects an oversized body before it is applied", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleCreateTeacher(
      adminRequest(TEACHERS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        body: { externalId: "teacher-1", displayName: "x".repeat(20_000) },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(413);
    expect(await errorCodeOf(response)).toBe("PAYLOAD_TOO_LARGE");
    expect(
      fixture.database.context.db.select().from(teachers).all(),
    ).toHaveLength(0);
  });

  it("answers an unexpected failure with a safe error and no stack trace", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    vi.spyOn(TeacherService.prototype, "list").mockImplementation(() => {
      throw new Error("SQLITE_ERROR: no such table administrators_secret");
    });

    const response = await handleListTeachers(
      adminRequest(TEACHERS_URL, { cookie }),
      fixture.runtime,
    );
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(500);
    expect((body.error as { code: string }).code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("SQLITE_ERROR");
    expect(JSON.stringify(body)).not.toContain("administrators_secret");
    expect(JSON.stringify(body)).not.toContain("stack");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects a cookie authenticated mutation when no trusted origin is configured", async () => {
    // A production deployment without `APP_ORIGIN` or `PUBLIC_ORIGIN` has no
    // trusted authority: the Host header is never used as one.
    fixture = await createAdminFixture({ allowedOrigins: [] });
    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
    });
    const issued = sessions.issue(fixture.admin.id);
    const cookie = `${ADMIN_SESSION_COOKIE_NAME}=${issued.token}`;

    const response = await handleCreateTeacher(
      adminRequest(TEACHERS_URL, {
        method: "POST",
        cookie,
        origin: TEST_ORIGIN,
        headers: { host: "localhost:3000" },
        body: { externalId: "teacher-1", displayName: "María" },
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(403);
    expect(await errorCodeOf(response)).toBe("CROSS_SITE_REQUEST");
    expect(
      fixture.database.context.db.select().from(teachers).all(),
    ).toHaveLength(0);
  });

  it("sets safe response headers on every admin response", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleListTeachers(
      adminRequest(TEACHERS_URL, { cookie }),
      fixture.runtime,
    );

    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("content-security-policy")).toContain(
      "default-src 'none'",
    );
  });
});
