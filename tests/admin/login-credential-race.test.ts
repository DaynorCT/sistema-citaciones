import { afterEach, describe, expect, it, vi } from "vitest";

import { eq } from "drizzle-orm";

import { handleUpdateAdministrator } from "@/admin/administrator-handlers";
import { adminSessions, auditLogs } from "@/db/schema";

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

/**
 * Gate of the password verification.
 *
 * The gate pauses the verification of the next password so the test can
 * commit a password reset while the login is still in flight.
 */
const gate = vi.hoisted(() => {
  let armed = false;
  let paused = false;
  let release: (() => void) | undefined;
  let reached: (() => void) | undefined;

  return {
    arm() {
      armed = true;
    },
    isArmed() {
      return armed;
    },
    async pause(): Promise<void> {
      paused = true;
      reached?.();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      paused = false;
      armed = false;
    },
    whenPaused(): Promise<void> {
      if (paused) return Promise.resolve();
      return new Promise<void>((resolve) => {
        reached = resolve;
      });
    },
    releaseNow() {
      release?.();
    },
  };
});

vi.mock("@/auth/password", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/auth/password")>();
  return {
    ...actual,
    verifyPassword: async (hash: string, password: string) => {
      if (gate.isArmed()) await gate.pause();
      return actual.verifyPassword(hash, password);
    },
  };
});

/**
 * Counts the successful logins of an administrator.
 *
 * The count is taken before the race and after it, so the assertion does not
 * depend on the events that the fixture already produced.
 */
function countSuccessfulLogins(
  fixture: AdminFixture,
  administratorId: string,
): number {
  return fixture.database.context.db
    .select()
    .from(auditLogs)
    .all()
    .filter(
      (event) =>
        event.action === "admin.login.succeeded" &&
        event.entityId === administratorId,
    ).length;
}

describe("administrator credential race", () => {
  let fixture: AdminFixture | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
    gate.releaseNow();
    vi.restoreAllMocks();
  });

  it("does not open a session when the password changes during the verification", async () => {
    fixture = await createAdminFixture();
    const current = fixture;
    const cookie = await loginCookie(current.runtime, current.superAdmin.email);
    const successesBefore = countSuccessfulLogins(current, current.admin.id);

    // The login of the old password starts and pauses inside the
    // verification of the credential.
    gate.arm();
    const pending = login(
      current.runtime,
      current.admin.email,
      TEST_ADMIN_PASSWORD,
    );
    pending.catch(() => undefined);
    await gate.whenPaused();

    // The password is reset while the login is in flight.
    const reset = await handleUpdateAdministrator(
      adminRequest(`${ADMINISTRATORS_URL}/${current.admin.id}`, {
        method: "PATCH",
        cookie,
        origin: TEST_ORIGIN,
        body: { password: "A brand new admin password 2026!" },
      }),
      current.runtime,
      current.admin.id,
    );
    expect(reset.status).toBe(200);

    gate.releaseNow();
    const response = await pending;

    expect(response.status).toBe(401);
    expect(await errorCodeOf(response)).toBe("INVALID_CREDENTIALS");

    const sessions = current.database.context.db
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.administratorId, current.admin.id))
      .all();
    expect(
      sessions.filter((session) => session.status === "active"),
    ).toHaveLength(0);

    // The rejected login adds no successful login event.
    expect(countSuccessfulLogins(current, current.admin.id)).toBe(
      successesBefore,
    );

    const events = current.database.context.db
      .select()
      .from(auditLogs)
      .all()
      .filter((event) => event.entityId === current.admin.id);
    expect(
      events.filter((event) => event.action === "admin.login.failed"),
    ).toHaveLength(1);
  });

  it("opens the session when the credential did not change", async () => {
    fixture = await createAdminFixture();
    const current = fixture;

    gate.arm();
    const pending = login(
      current.runtime,
      current.admin.email,
      TEST_ADMIN_PASSWORD,
    );
    pending.catch(() => undefined);
    await gate.whenPaused();
    gate.releaseNow();

    const response = await pending;

    expect(response.status).toBe(200);

    const sessions = current.database.context.db
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.administratorId, current.admin.id))
      .all();
    expect(
      sessions.filter((session) => session.status === "active"),
    ).toHaveLength(1);
  });
});
