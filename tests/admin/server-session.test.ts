import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hashPassword } from "@/auth/password";
import {
  SESSION_COOKIE_NAME,
  SESSION_SECRET_ENV_VAR,
} from "@/citaciones/session";

const TEST_SECRET = "citaciones-test-session-secret-32b-min";
const TEST_PASSWORD = "A strong admin password 2025!";

const hoisted = vi.hoisted(() => ({
  headerStore: new Headers(),
  dbDir: "",
}));

vi.mock("next/headers", () => ({
  headers: async () => hoisted.headerStore,
}));

function pushPrismaSchema(dbPath: string): void {
  process.env.DATABASE_URL = `file:${dbPath}`;
  execFileSync(
    "npx",
    ["prisma", "db", "push", "--skip-generate"],
    {
      cwd: join(import.meta.dirname, "../.."),
      env: process.env,
      stdio: "pipe",
    },
  );
}

describe("server side session resolution", () => {
  let previousDbUrl: string | undefined;
  let previousSecret: string | undefined;
  let resolveServerSession: typeof import("@/app/admin/session").resolveServerSession;
  let prisma: typeof import("@/lib/prisma").prisma;

  beforeEach(async () => {
    previousDbUrl = process.env.DATABASE_URL;
    previousSecret = process.env[SESSION_SECRET_ENV_VAR];

    hoisted.dbDir = mkdtempSync(join(tmpdir(), "citaciones-session-test-"));
    const dbPath = join(hoisted.dbDir, "citaciones.db");
    pushPrismaSchema(dbPath);
    process.env[SESSION_SECRET_ENV_VAR] = TEST_SECRET;

    const g = globalThis as typeof globalThis & { prisma?: unknown };
    delete g.prisma;
    vi.resetModules();
    resolveServerSession = (await import("@/app/admin/session"))
      .resolveServerSession;
    ({ prisma } = await import("@/lib/prisma"));
  });

  afterEach(async () => {
    await prisma.$disconnect();
    if (hoisted.dbDir) {
      rmSync(hoisted.dbDir, { recursive: true, force: true });
      hoisted.dbDir = "";
    }
    hoisted.headerStore = new Headers();

    if (previousDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDbUrl;

    if (previousSecret === undefined) delete process.env[SESSION_SECRET_ENV_VAR];
    else process.env[SESSION_SECRET_ENV_VAR] = previousSecret;

    vi.restoreAllMocks();
  });

  it("resolves the session from citaciones.db without any HTTP request", async () => {
    const hashContrasena = await hashPassword(TEST_PASSWORD);
    const usuario = await prisma.usuario.create({
      data: {
        email: "admin@test.local",
        nombre: "Admin Test",
        hashContrasena,
        rol: "admin",
        estado: "ACTIVO",
      },
    });

    const { UsuarioSessionService } = await import(
      "@/citaciones/usuario-session-service"
    );
    const sessions = new UsuarioSessionService(TEST_SECRET);
    const issued = await sessions.issue(usuario.id);

    hoisted.headerStore = new Headers({
      cookie: `${SESSION_COOKIE_NAME}=${issued.token}`,
      host: "attacker.example.com",
      "x-forwarded-host": "attacker.example.com",
      "x-forwarded-proto": "https",
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const session = await resolveServerSession();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(session?.administrator.email).toBe(usuario.email);
    expect(session?.administrator.role).toBe("admin");
    expect(session?.session.id).toBe(issued.session.id);
    expect(session?.permissions).toContain("plantillas:write");
    expect(session?.permissions).not.toContain("teachers:write");
  });

  it("treats a visitor without a valid session as anonymous", async () => {
    hoisted.headerStore = new Headers({
      cookie: `${SESSION_COOKIE_NAME}=not-a-real-token`,
    });

    expect(await resolveServerSession()).toBeNull();
  });

  it("fails closed when the session secret is not configured", async () => {
    const hashContrasena = await hashPassword(TEST_PASSWORD);
    const usuario = await prisma.usuario.create({
      data: {
        email: "other@test.local",
        nombre: "Other",
        hashContrasena,
        rol: "admin",
        estado: "ACTIVO",
      },
    });

    const { UsuarioSessionService } = await import(
      "@/citaciones/usuario-session-service"
    );
    const sessions = new UsuarioSessionService(TEST_SECRET);
    const issued = await sessions.issue(usuario.id);

    hoisted.headerStore = new Headers({
      cookie: `${SESSION_COOKIE_NAME}=${issued.token}`,
    });

    const { resolveSessionFromCookie } = await import("@/app/admin/session");
    expect(
      await resolveSessionFromCookie(hoisted.headerStore.get("cookie"), {
        sessionSecret: undefined,
      }),
    ).toBeNull();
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
