import { afterEach, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";

import {
  handleAdminLogin,
  handleAdminLogout,
  handleAdminMe,
} from "@/admin/auth-handlers";
import { adminSessions, administrators, auditLogs } from "@/db/schema";

import {
  adminRequest,
  createAdminFixture,
  errorCodeOf,
  login,
  loginCookie,
  sessionTokenOf,
  TEST_ADMIN_PASSWORD,
  TEST_ORIGIN,
  type AdminFixture,
} from "./fixture";

const LOGIN_URL = "http://localhost:3000/api/v1/admin/auth/login";
const ME_URL = "http://localhost:3000/api/v1/admin/auth/me";
const LOGOUT_URL = "http://localhost:3000/api/v1/admin/auth/logout";

describe("admin authentication API", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
  });

  it("creates a revocable session with a hardened cookie", async () => {
    fixture = await createAdminFixture({ secureCookies: true });

    const response = await login(fixture.runtime, fixture.superAdmin.email);

    expect(response.status).toBe(200);
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toContain("Secure");
    expect(setCookie.toLowerCase()).not.toContain("domain");
    expect(response.headers.get("cache-control")).toBe("no-store");

    const body = (await response.json()) as Record<string, unknown>;
    expect(body.administrator).toMatchObject({
      email: fixture.superAdmin.email,
      role: "super_admin",
      status: "active",
    });
    expect(JSON.stringify(body)).not.toContain("password");
    expect(JSON.stringify(body)).not.toContain(sessionTokenOf(response));
  });

  it("keeps the session usable across requests and resolves it in me", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const response = await handleAdminMe(
      adminRequest(ME_URL, { cookie }),
      fixture.runtime,
    );
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body.administrator).toMatchObject({
      email: fixture.admin.email,
      role: "admin",
    });
    expect(body.permissions).toContain("teachers:write");
    expect(body.permissions).not.toContain("administrators:write");
    expect(JSON.stringify(body)).not.toContain("passwordHash");
    expect(JSON.stringify(body)).not.toContain("tokenHash");
  });

  it("rejects a request without a session", async () => {
    fixture = await createAdminFixture();

    const response = await handleAdminMe(
      adminRequest(ME_URL),
      fixture.runtime,
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: {
        code: "UNAUTHENTICATED",
        message: "Se requiere una sesión de administrador activa.",
      },
    });
  });

  it("answers with the same generic error for an unknown email and a wrong password", async () => {
    fixture = await createAdminFixture();

    const unknownEmail = await login(
      fixture.runtime,
      "unknown@example.com",
      TEST_ADMIN_PASSWORD,
    );
    const wrongPassword = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "Another wrong password 2025!",
    );

    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.status).toBe(401);

    const unknownBody = await unknownEmail.json();
    const wrongBody = await wrongPassword.json();
    expect(unknownBody).toEqual(wrongBody);
    expect(JSON.stringify(unknownBody)).not.toContain("unknown@example.com");
  });

  it("never stores the password or the session token", async () => {
    fixture = await createAdminFixture();
    const response = await login(fixture.runtime, fixture.superAdmin.email);
    const token = sessionTokenOf(response);

    const session = fixture.database.context.db
      .select()
      .from(adminSessions)
      .get();
    const administrator = fixture.database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.email, fixture.superAdmin.email))
      .get();

    expect(JSON.stringify(session)).not.toContain(token);
    expect(JSON.stringify(session)).not.toContain(TEST_ADMIN_PASSWORD);
    expect(administrator?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(administrator?.passwordHash).not.toContain(TEST_ADMIN_PASSWORD);
  });

  it("audits successful and failed logins without the password or the token", async () => {
    fixture = await createAdminFixture();

    await login(fixture.runtime, fixture.superAdmin.email);
    await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
    );

    const events = fixture.database.context.db.select().from(auditLogs).all();
    const actions = events.map((event) => event.action);

    expect(actions).toContain("admin.login.succeeded");
    expect(actions).toContain("admin.login.failed");

    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain(TEST_ADMIN_PASSWORD);
    expect(serialized).not.toContain("wrong password 2025");
  });

  it("rate limits repeated login attempts", async () => {
    fixture = await createAdminFixture({ loginLimit: 2 });

    await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
    );
    await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
    );
    const limited = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
    );

    expect(limited.status).toBe(429);
    expect(await errorCodeOf(limited)).toBe("RATE_LIMITED");
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });

  it("does not spend the per-account budget on successful logins", async () => {
    fixture = await createAdminFixture({ loginLimit: 2 });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await login(fixture.runtime, fixture.superAdmin.email);
      expect(response.status).toBe(200);
    }
  });

  it("clears the failed attempts of an account after a successful login", async () => {
    fixture = await createAdminFixture({ loginLimit: 2 });

    const first = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
    );
    expect(first.status).toBe(401);

    const success = await login(fixture.runtime, fixture.superAdmin.email);
    expect(success.status).toBe(200);

    const third = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
    );
    expect(third.status).toBe(401);

    const fourth = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
    );
    expect(fourth.status).toBe(401);

    const fifth = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
    );
    expect(fifth.status).toBe(429);
    expect(await errorCodeOf(fifth)).toBe("RATE_LIMITED");
  });

  it("keeps the per-account bucket when the client address rotates", async () => {
    fixture = await createAdminFixture({ loginLimit: 2 });

    const first = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
      { "x-forwarded-for": "1.1.1.1" },
    );
    const second = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
      { "x-forwarded-for": "2.2.2.2" },
    );
    const limited = await login(
      fixture.runtime,
      fixture.superAdmin.email,
      "wrong password 2025",
      { "x-forwarded-for": "3.3.3.3" },
    );

    expect(first.status).toBe(401);
    expect(second.status).toBe(401);
    expect(limited.status).toBe(429);
    expect(await errorCodeOf(limited)).toBe("RATE_LIMITED");
  });

  it("bounds the audit growth of the rate limited logins", async () => {
    fixture = await createAdminFixture({
      loginLimit: 1,
      rateLimitAuditLimit: 3,
    });

    // The first attempt with a wrong password is audited normally.
    const first = await login(
      fixture.runtime,
      fixture.admin.email,
      "wrong password 2025",
    );
    expect(first.status).toBe(401);

    // The following attempts exceed the per-account bucket.
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const response = await login(
        fixture.runtime,
        fixture.admin.email,
        "wrong password 2025",
      );
      expect(response.status).toBe(429);
      expect(await errorCodeOf(response)).toBe("RATE_LIMITED");
    }

    const events = fixture.database.context.db.select().from(auditLogs).all();
    const rateLimited = events.filter((event) =>
      event.metadata.includes("rate_limited"),
    );
    const invalidPassword = events.filter((event) =>
      event.metadata.includes("invalid_password"),
    );

    // The audit of a rate limited attempt is bounded by the audit limiter.
    expect(rateLimited.length).toBeLessThanOrEqual(3);
    // A normal invalid password attempt is still audited.
    expect(invalidPassword).toHaveLength(1);
    // The rejected attempts never open a session.
    expect(
      fixture.database.context.db.select().from(adminSessions).all(),
    ).toHaveLength(0);
  });

  it("keeps the global bucket when the account rotates", async () => {
    fixture = await createAdminFixture({ globalLoginLimit: 3 });

    const statuses: number[] = [];
    for (const email of [
      "one@example.com",
      "two@example.com",
      "three@example.com",
      "four@example.com",
    ]) {
      const response = await login(
        fixture.runtime,
        email,
        "wrong password 2025",
        { "x-forwarded-for": "1.1.1.1" },
      );
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 3)).toEqual([401, 401, 401]);
    expect(statuses[3]).toBe(429);
  });

  it("gives no access to a suspended administrator", async () => {
    fixture = await createAdminFixture();

    fixture.database.context.db
      .update(administrators)
      .set({ status: "suspended" })
      .where(eq(administrators.email, fixture.admin.email))
      .run();

    const response = await login(fixture.runtime, fixture.admin.email);
    expect(response.status).toBe(401);
    expect(await errorCodeOf(response)).toBe("INVALID_CREDENTIALS");
  });

  it("blocks a session whose administrator was suspended afterwards", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    fixture.database.context.db
      .update(administrators)
      .set({ status: "suspended" })
      .where(eq(administrators.email, fixture.admin.email))
      .run();

    const response = await handleAdminMe(
      adminRequest(ME_URL, { cookie }),
      fixture.runtime,
    );

    expect(response.status).toBe(403);
    expect(await errorCodeOf(response)).toBe("ACCOUNT_SUSPENDED");
  });

  it("replaces the previous session when the administrator logs in again", async () => {
    fixture = await createAdminFixture();
    const firstCookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const first = await handleAdminMe(
      adminRequest(ME_URL, { cookie: firstCookie }),
      fixture.runtime,
    );
    expect(first.status).toBe(200);

    await loginCookie(fixture.runtime, fixture.admin.email);

    const replaced = await handleAdminMe(
      adminRequest(ME_URL, { cookie: firstCookie }),
      fixture.runtime,
    );
    expect(replaced.status).toBe(401);
    expect(await errorCodeOf(replaced)).toBe("UNAUTHENTICATED");
  });

  it("revokes the session on logout and clears the cookie", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    const logout = await handleAdminLogout(
      adminRequest(LOGOUT_URL, { method: "POST", cookie, origin: TEST_ORIGIN }),
      fixture.runtime,
    );

    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");

    const afterLogout = await handleAdminMe(
      adminRequest(ME_URL, { cookie }),
      fixture.runtime,
    );
    expect(afterLogout.status).toBe(401);
    expect(await errorCodeOf(afterLogout)).toBe("UNAUTHENTICATED");
  });

  it("expires the session after the fixed lifetime", async () => {
    fixture = await createAdminFixture();
    const cookie = await loginCookie(fixture.runtime, fixture.admin.email);

    fixture.advance(8 * 60 * 60 * 1_000 + 1_000);

    const response = await handleAdminMe(
      adminRequest(ME_URL, { cookie }),
      fixture.runtime,
    );

    expect(response.status).toBe(401);
    expect(await errorCodeOf(response)).toBe("SESSION_EXPIRED");
  });

  it("rejects a login body that is not JSON", async () => {
    fixture = await createAdminFixture();

    const response = await handleAdminLogin(
      new Request(LOGIN_URL, {
        method: "POST",
        headers: { "content-type": "text/plain", origin: TEST_ORIGIN },
        body: "email=super@example.com",
      }),
      fixture.runtime,
    );

    expect(response.status).toBe(415);
    expect(await errorCodeOf(response)).toBe("UNSUPPORTED_MEDIA_TYPE");
  });
});
