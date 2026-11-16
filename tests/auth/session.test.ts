import { afterEach, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";

import { AdminSessionService } from "@/auth/session-service";
import {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_TTL_MS,
  buildClearedSessionCookie,
  buildSessionCookie,
  hashSessionToken,
  readSessionCookie,
} from "@/auth/session";
import { adminSessions, administrators } from "@/db/schema";

import {
  createAdminFixture,
  TEST_SESSION_SECRET,
  type AdminFixture,
} from "../admin/fixture";

describe("administrator sessions", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("persists only the hash of an opaque high entropy token", async () => {
    fixture = await createAdminFixture();
    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
      now: fixture.runtime.now,
    });

    const issued = sessions.issue(fixture.superAdmin.id);

    expect(issued.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(issued.token).not.toContain(fixture.superAdmin.id);

    const stored = fixture.database.context.db
      .select()
      .from(adminSessions)
      .get();

    expect(stored?.tokenHash).not.toBe(issued.token);
    expect(stored?.tokenHash).toBe(
      hashSessionToken(issued.token, TEST_SESSION_SECRET),
    );
    expect(JSON.stringify(stored)).not.toContain(issued.token);
  });

  it("issues a distinct token for every session", async () => {
    fixture = await createAdminFixture();
    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
    });

    const first = sessions.issue(fixture.superAdmin.id);
    const second = sessions.issue(fixture.superAdmin.id);

    expect(first.token).not.toBe(second.token);
    expect(first.session.id).not.toBe(second.session.id);
  });

  it("resolves an active session and rejects an expired one", async () => {
    fixture = await createAdminFixture();
    let now = new Date("2026-11-13T12:00:00.000Z");
    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
      now: () => new Date(now.getTime()),
    });
    const issued = sessions.issue(fixture.superAdmin.id);

    expect(issued.session.expiresAt.toISOString()).toBe(
      new Date(
        new Date("2026-11-13T12:00:00.000Z").getTime() + ADMIN_SESSION_TTL_MS,
      ).toISOString(),
    );

    const resolved = sessions.resolve(issued.token);
    expect(resolved.ok).toBe(true);

    // One millisecond before the expiry the session is still valid.
    now = new Date(issued.session.expiresAt.getTime() - 1);
    expect(sessions.resolve(issued.token).ok).toBe(true);

    // At the expiry the session is rejected and marked as expired.
    now = new Date(issued.session.expiresAt.getTime());
    const expired = sessions.resolve(issued.token);
    expect(expired).toEqual({ ok: false, reason: "expired" });

    const stored = fixture.database.context.db
      .select()
      .from(adminSessions)
      .get();
    expect(stored?.status).toBe("expired");
  });

  it("rejects a revoked session", async () => {
    fixture = await createAdminFixture();
    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
    });
    const issued = sessions.issue(fixture.superAdmin.id);

    sessions.revoke(issued.session.id);

    expect(sessions.resolve(issued.token)).toEqual({
      ok: false,
      reason: "revoked",
    });
  });

  it("revokes every session of an administrator at once", async () => {
    fixture = await createAdminFixture();
    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
    });
    const first = sessions.issue(fixture.admin.id);
    const second = sessions.issue(fixture.admin.id);

    const revoked = sessions.revokeAllForAdministrator(fixture.admin.id);

    expect(revoked).toBe(2);
    expect(sessions.resolve(first.token).ok).toBe(false);
    expect(sessions.resolve(second.token).ok).toBe(false);
  });

  it("refuses a session of a suspended administrator", async () => {
    fixture = await createAdminFixture();
    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
    });
    const issued = sessions.issue(fixture.admin.id);

    fixture.database.context.db
      .update(administrators)
      .set({ status: "suspended" })
      .where(eq(administrators.email, fixture.admin.email))
      .run();

    expect(sessions.resolve(issued.token)).toEqual({
      ok: false,
      reason: "administrator_inactive",
    });
  });

  it("builds a cookie with the documented attributes and no Domain", () => {
    const cookie = buildSessionCookie("token-value", {
      secure: true,
      maxAgeSeconds: 60,
    });

    expect(cookie).toContain(`${ADMIN_SESSION_COOKIE_NAME}=token-value`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("Max-Age=60");
    expect(cookie.toLowerCase()).not.toContain("domain");

    const development = buildSessionCookie("token-value", {
      secure: false,
      maxAgeSeconds: 60,
    });
    expect(development).not.toContain("Secure");
    expect(development.toLowerCase()).not.toContain("domain");
  });

  it("clears the cookie with a zero lifetime", () => {
    const cookie = buildClearedSessionCookie({ secure: true });

    expect(cookie).toContain(`${ADMIN_SESSION_COOKIE_NAME}=`);
    expect(cookie).toContain("Max-Age=0");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
  });

  it("reads the session token from the cookie header only", () => {
    const request = new Request("http://localhost:3000/api/v1/admin/auth/me", {
      headers: { cookie: `other=1; ${ADMIN_SESSION_COOKIE_NAME}=abc123` },
    });

    expect(readSessionCookie(request)).toBe("abc123");
    expect(
      readSessionCookie(
        new Request("http://localhost:3000/api/v1/admin/auth/me"),
      ),
    ).toBeNull();
  });
});
