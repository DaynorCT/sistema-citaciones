import { generateKeyPairSync, randomUUID } from "node:crypto";

import { hashPassword } from "@/auth/password";
import { ADMIN_SESSION_COOKIE_NAME } from "@/auth/session";
import { createAdminRuntime, type AdminRuntime } from "@/admin/runtime";
import { runMigrations } from "@/db/migrations";
import { administrators } from "@/db/schema";
import { FixedWindowRateLimiter } from "@/lib/rate-limit";
import { ActivationCodeService } from "@/licensing/activation-code-service";
import { ActivationService } from "@/licensing/activation-service";
import { Ed25519EntitlementSigner } from "@/licensing/entitlement";
import { LicenseService } from "@/licensing/license-service";
import { TeacherService } from "@/licensing/teacher-service";

import { createTestDatabase, type TestDatabase } from "../helpers/database";

export const TEST_SESSION_SECRET =
  "sidn-test-only-session-secret-32-bytes-minimum-value";
export const TEST_HASH_SECRET =
  "sidn-test-only-hmac-secret-32-bytes-minimum-value";
export const TEST_ADMIN_PASSWORD = "A strong admin password 2025!";
export const TEST_ORIGIN = "http://localhost:3000";
export const TEST_NOW = new Date("2026-11-13T12:00:00.000Z");

export interface AdministratorFixture {
  id: string;
  email: string;
  name: string;
  role: "super_admin" | "admin" | "auditor";
}

export interface AdminFixture {
  database: TestDatabase;
  runtime: AdminRuntime;
  superAdmin: AdministratorFixture;
  admin: AdministratorFixture;
  auditor: AdministratorFixture;
  /** Moves the injected clock forward. */
  advance(milliseconds: number): void;
  cleanup(): void;
}

export interface AdminFixtureOptions {
  allowedOrigins?: string[];
  /** Allows the loopback `Host` fallback of an explicit local development. */
  allowLocalHostFallback?: boolean;
  secureCookies?: boolean;
  /** Maximum login attempts of one account inside the window. */
  loginLimit?: number;
  /** Maximum login attempts of every account inside the window. */
  globalLoginLimit?: number;
  /** Maximum persisted rate-limit audit events inside the window. */
  rateLimitAuditLimit?: number;
  now?: Date;
}

let cachedPasswordHash: Promise<string> | undefined;

function testPasswordHash(): Promise<string> {
  cachedPasswordHash ??= hashPassword(TEST_ADMIN_PASSWORD);
  return cachedPasswordHash;
}

export async function createAdminFixture(
  options: AdminFixtureOptions = {},
): Promise<AdminFixture> {
  const database = createTestDatabase();
  runMigrations(database.context.sqlite);

  const passwordHash = await testPasswordHash();
  const createdAt = options.now ?? TEST_NOW;

  const insert = (
    email: string,
    name: string,
    role: AdministratorFixture["role"],
  ): AdministratorFixture => {
    const id = randomUUID();
    database.context.db
      .insert(administrators)
      .values({
        id,
        email,
        name,
        passwordHash,
        role,
        status: "active",
        createdAt,
        updatedAt: createdAt,
      })
      .run();
    return { id, email, name, role };
  };

  const superAdmin = insert(
    "super@example.com",
    "Super Administrador",
    "super_admin",
  );
  const admin = insert("admin@example.com", "Administrador", "admin");
  const auditor = insert("auditor@example.com", "Auditor", "auditor");

  let currentTime = new Date(createdAt.getTime());
  const limit = options.loginLimit ?? 100;

  const runtime = createAdminRuntime({
    context: database.context,
    sessionSecret: TEST_SESSION_SECRET,
    hashSecret: TEST_HASH_SECRET,
    allowedOrigins: options.allowedOrigins ?? [TEST_ORIGIN],
    allowLocalHostFallback: options.allowLocalHostFallback ?? false,
    secureCookies: options.secureCookies ?? false,
    limiter: new FixedWindowRateLimiter({
      "login-global": {
        limit: options.globalLoginLimit ?? 100,
        windowMs: 60_000,
        scope: "global",
      },
      "login-account": { limit, windowMs: 60_000 },
      "login-rate-limit-audit": {
        limit: options.rateLimitAuditLimit ?? 10,
        windowMs: 60_000,
        scope: "global",
      },
    }),
    now: () => new Date(currentTime.getTime()),
  });

  return {
    database,
    runtime,
    superAdmin,
    admin,
    auditor,
    advance(milliseconds: number) {
      currentTime = new Date(currentTime.getTime() + milliseconds);
    },
    cleanup() {
      database.cleanup();
    },
  };
}

/** Reads the session token of a login response. */
export function sessionTokenOf(response: Response): string {
  const header = response.headers.get("set-cookie");
  if (!header) throw new Error("The response does not set a session cookie.");

  const pair = header.split(";")[0] ?? "";
  const separator = pair.indexOf("=");
  if (separator === -1) throw new Error("The session cookie is malformed.");
  return pair.slice(separator + 1);
}

/** Creates a teacher through the licensing domain. */
export function createTeacherFixture(fixture: AdminFixture): string {
  return new TeacherService(fixture.database.context).create(
    {
      externalId: `teacher-${randomUUID()}`,
      email: `teacher-${randomUUID()}@example.com`,
      displayName: "María López",
    },
    { type: "admin", id: fixture.superAdmin.id },
  ).id;
}

/** Creates a license through the licensing domain. */
export function createLicenseFixture(
  fixture: AdminFixture,
  teacherId: string,
): string {
  return new LicenseService(fixture.database.context, {
    now: fixture.runtime.now,
  }).create(
    {
      teacherId,
      startsAt: new Date("2026-01-01T00:00:00.000Z"),
      endsAt: new Date("2027-11-13T00:00:00.000Z"),
    },
    { type: "admin", id: fixture.superAdmin.id },
  ).id;
}

/** Creates an activation code through the licensing domain. */
export function createCodeFixture(
  fixture: AdminFixture,
  licenseId: string,
): { id: string; code: string } {
  const created = new ActivationCodeService(fixture.database.context, {
    hashSecret: TEST_HASH_SECRET,
    now: fixture.runtime.now,
  }).create({ licenseId }, { type: "admin", id: fixture.superAdmin.id });
  return { id: created.id, code: created.code };
}

let signer: Ed25519EntitlementSigner | undefined;

function testSigner(): Ed25519EntitlementSigner {
  if (!signer) {
    const keyPair = generateKeyPairSync("ed25519");
    signer = new Ed25519EntitlementSigner(
      keyPair.privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    );
  }
  return signer;
}

/** Redeems a code so that a device activation exists. */
export function createActivationFixture(
  fixture: AdminFixture,
  licenseId: string,
  teacherId: string,
): string {
  const { code } = createCodeFixture(fixture, licenseId);
  const activations = new ActivationService(fixture.database.context, {
    hashSecret: TEST_HASH_SECRET,
    signer: testSigner(),
    now: fixture.runtime.now,
  });
  return activations.redeem({
    code,
    installationId: "11111111-1111-4111-8111-111111111111",
    appVersion: "1.0.0",
    deviceName: "Samsung A54",
  }).activationId;
}

/** Reads the machine code of an error response. */
export async function errorCodeOf(response: Response): Promise<string> {
  const body = (await response.json()) as { error?: { code?: string } };
  return body.error?.code ?? "";
}

/** Builds the `Cookie` header that a browser would send. */
export function cookieHeaderOf(response: Response): string {
  return `${ADMIN_SESSION_COOKIE_NAME}=${sessionTokenOf(response)}`;
}

export interface AdminRequestOptions {
  method?: string;
  body?: unknown;
  cookie?: string;
  origin?: string | null;
  headers?: Record<string, string>;
}

export function adminRequest(
  url: string,
  options: AdminRequestOptions = {},
): Request {
  const headers = new Headers(options.headers ?? {});
  const method = options.method ?? "GET";

  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.origin === null) {
    headers.delete("origin");
  } else if (options.origin !== undefined) {
    headers.set("origin", options.origin);
  }

  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
    return new Request(url, {
      method,
      headers,
      body: JSON.stringify(options.body),
    });
  }

  return new Request(url, { method, headers });
}

/** Logs in and returns the response of the login request. */
export async function login(
  runtime: AdminRuntime,
  email: string,
  password: string = TEST_ADMIN_PASSWORD,
  headers: Record<string, string> = {},
): Promise<Response> {
  const { handleAdminLogin } = await import("@/admin/auth-handlers");
  return handleAdminLogin(
    adminRequest("http://localhost:3000/api/v1/admin/auth/login", {
      method: "POST",
      body: { email, password },
      origin: TEST_ORIGIN,
      headers,
    }),
    runtime,
  );
}

/** Logs in and returns the cookie header of the created session. */
export async function loginCookie(
  runtime: AdminRuntime,
  email: string,
  password: string = TEST_ADMIN_PASSWORD,
): Promise<string> {
  const response = await login(runtime, email, password);
  if (response.status !== 200) {
    throw new Error(`The login failed with status ${response.status}.`);
  }
  return cookieHeaderOf(response);
}
