import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { AdminSessionService } from "@/auth/session-service";
import {
  ADMIN_SESSION_COOKIE_NAME,
  ADMIN_SESSION_SECRET_ENV_VAR,
} from "@/auth/session";
import type { DatabaseContext } from "@/db/client";

import {
  createAdminFixture,
  TEST_SESSION_SECRET,
  type AdminFixture,
} from "./fixture";

const hoisted = vi.hoisted(() => ({
  headerStore: new Headers(),
  context: undefined as DatabaseContext | undefined,
}));

vi.mock("next/headers", () => ({
  headers: async () => hoisted.headerStore,
}));

vi.mock("@/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db/client")>();
  return { ...actual, getDatabase: () => hoisted.context };
});

const { resolveServerSession } = await import("@/app/admin/session");

describe("server side session resolution", () => {
  let fixture: AdminFixture | undefined;
  let previousSecret: string | undefined;

  afterEach(() => {
    fixture?.cleanup();
    fixture = undefined;
    hoisted.context = undefined;
    hoisted.headerStore = new Headers();

    if (previousSecret === undefined) {
      delete process.env[ADMIN_SESSION_SECRET_ENV_VAR];
    } else {
      process.env[ADMIN_SESSION_SECRET_ENV_VAR] = previousSecret;
    }
    previousSecret = undefined;
    vi.restoreAllMocks();
  });

  it("resolves the session from the local database without any HTTP request", async () => {
    fixture = await createAdminFixture();
    hoisted.context = fixture.database.context;
    previousSecret = process.env[ADMIN_SESSION_SECRET_ENV_VAR];
    process.env[ADMIN_SESSION_SECRET_ENV_VAR] = TEST_SESSION_SECRET;

    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
    });
    const issued = sessions.issue(fixture.admin.id);

    hoisted.headerStore = new Headers({
      cookie: `${ADMIN_SESSION_COOKIE_NAME}=${issued.token}`,
      host: "attacker.example.com",
      "x-forwarded-host": "attacker.example.com",
      "x-forwarded-proto": "https",
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const session = await resolveServerSession();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(session?.administrator.email).toBe(fixture.admin.email);
    expect(session?.administrator.role).toBe("admin");
    expect(session?.session.id).toBe(issued.session.id);
    expect(session?.permissions).toContain("teachers:write");
    expect(session?.permissions).not.toContain("administrators:write");
  });

  it("treats a visitor without a valid session as anonymous", async () => {
    fixture = await createAdminFixture();
    hoisted.context = fixture.database.context;
    previousSecret = process.env[ADMIN_SESSION_SECRET_ENV_VAR];
    process.env[ADMIN_SESSION_SECRET_ENV_VAR] = TEST_SESSION_SECRET;

    hoisted.headerStore = new Headers({
      cookie: `${ADMIN_SESSION_COOKIE_NAME}=not-a-real-token`,
    });

    expect(await resolveServerSession()).toBeNull();
  });

  it("fails closed when the session secret is not configured", async () => {
    fixture = await createAdminFixture();
    hoisted.context = fixture.database.context;
    previousSecret = process.env[ADMIN_SESSION_SECRET_ENV_VAR];
    delete process.env[ADMIN_SESSION_SECRET_ENV_VAR];

    const sessions = new AdminSessionService(fixture.database.context, {
      sessionSecret: TEST_SESSION_SECRET,
    });
    const issued = sessions.issue(fixture.admin.id);

    hoisted.headerStore = new Headers({
      cookie: `${ADMIN_SESSION_COOKIE_NAME}=${issued.token}`,
    });

    expect(await resolveServerSession()).toBeNull();
  });

  it("never derives a target host from the headers of the request", () => {
    const sessionSource = readFileSync(
      new URL("../../src/app/admin/session.ts", import.meta.url),
      "utf8",
    );
    const apiSource = readFileSync(
      new URL("../../src/lib/admin-api.ts", import.meta.url),
      "utf8",
    );

    expect(sessionSource).not.toMatch(/x-forwarded-host/i);
    expect(sessionSource).not.toMatch(/x-forwarded-proto/i);
    expect(sessionSource).not.toMatch(/resolveServerBaseUrl/);
    expect(sessionSource).not.toMatch(/fetch\s*\(/);
    expect(apiSource).not.toMatch(/x-forwarded-host/i);
    expect(apiSource).not.toMatch(/resolveServerBaseUrl/);
  });
});
