import { randomUUID } from "node:crypto";

import { AdminAuthService } from "@/auth/auth-service";
import { PASSWORD_MAX_LENGTH } from "@/auth/password";
import {
  buildClearedSessionCookie,
  buildSessionCookie,
  readSessionCookie,
} from "@/auth/session";
import { AdminSessionService } from "@/auth/session-service";
import { adminError, isAdminApiError } from "@/http/errors";
import { requireSession } from "@/http/guard";
import { readOptionalJsonBody } from "@/http/json";
import { jsonResponse } from "@/http/responses";
import { AuditRepository } from "@/licensing/repositories";

import { runAdminRequest } from "./runner";
import type { AdminRuntime } from "./runtime";
import { serializeAdministrator } from "./serializers";
import { optionalEmail } from "./validation";

/** Administrator authentication, logout and session introspection. */
export async function handleAdminLogin(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const body = await readOptionalJsonBody(request);
    const email = optionalEmail(body, "email");
    const password = body.password;

    if (!email || typeof password !== "string" || password.length === 0) {
      throw adminError("VALIDATION_ERROR", {
        field: !email ? "email" : "password",
      });
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
      throw adminError("VALIDATION_ERROR", { field: "password" });
    }

    const now = runtime.now().getTime();
    // The client address is never used as an identity: it is spoofable and
    // it would let an attacker rotate the bucket at will. The global bucket
    // is the backstop and the per-account bucket protects one account.
    const globalLimit = runtime.limiter.consume("login-global", "global", now);
    if (!globalLimit.allowed) {
      auditRateLimitedLogin(runtime, email, now);
      throw rateLimitedError(globalLimit.retryAfterSeconds);
    }

    // The per-account budget counts the failed attempts only. It is read
    // before the verification, so a blocked account never reaches the
    // password verification, and it is cleared after a success, so an
    // administrator is never locked out of its own account by its own
    // successful logins.
    const account = runtime.limiter.inspect("login-account", email, now);
    if (account.blocked) {
      auditRateLimitedLogin(runtime, email, now);
      throw rateLimitedError(account.retryAfterSeconds);
    }

    const auth = new AdminAuthService(runtime.context, {
      sessionSecret: runtime.sessionSecret,
      now: runtime.now,
    });

    let result: Awaited<ReturnType<AdminAuthService["login"]>>;
    try {
      result = await auth.login({ email, password });
    } catch (error) {
      // Only a rejected credential spends the budget of the account.
      if (isAdminApiError(error) && error.code === "INVALID_CREDENTIALS") {
        const failure = runtime.limiter.consume("login-account", email, now);
        if (!failure.allowed) {
          auditRateLimitedLogin(runtime, email, now);
          throw rateLimitedError(failure.retryAfterSeconds);
        }
      }
      throw error;
    }

    // A successful sign in clears the failures of the account.
    runtime.limiter.clearIdentity("login-account", email);

    const maxAgeSeconds = Math.max(
      0,
      Math.floor((result.expiresAt.getTime() - runtime.now().getTime()) / 1_000),
    );

    return jsonResponse(
      {
        administrator: serializeAdministrator(result.administrator),
        session: {
          id: result.sessionId,
          expiresAt: result.expiresAt.toISOString(),
        },
      },
      {
        status: 200,
        headers: {
          "set-cookie": buildSessionCookie(result.token, {
            secure: runtime.secureCookies,
            maxAgeSeconds,
          }),
        },
      },
    );
  });
}

/** Revokes the session of the caller. The operation is idempotent. */
export async function handleAdminLogout(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const token = readSessionCookie(request);
    if (token) {
      const sessions = new AdminSessionService(runtime.context, {
        sessionSecret: runtime.sessionSecret,
        now: runtime.now,
      });
      const resolution = sessions.resolve(token);
      if (resolution.ok) {
        new AdminAuthService(runtime.context, {
          sessionSecret: runtime.sessionSecret,
          now: runtime.now,
        }).logout(resolution.administrator.id, resolution.session.id);
      }
    }

    return jsonResponse(
      { ok: true },
      {
        status: 200,
        headers: {
          "set-cookie": buildClearedSessionCookie({
            secure: runtime.secureCookies,
          }),
        },
      },
    );
  });
}

/** Returns the administrator of the current session. */
export async function handleAdminMe(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);

    return jsonResponse({
      administrator: serializeAdministrator(auth.administrator),
      permissions: [...auth.permissions],
      session: {
        id: auth.session.id,
        expiresAt: auth.session.expiresAt.toISOString(),
      },
    });
  });
}

function rateLimitedError(retryAfterSeconds: number) {
  return adminError(
    "RATE_LIMITED",
    { retryAfterSeconds },
    { "retry-after": String(retryAfterSeconds) },
  );
}

function auditRateLimitedLogin(
  runtime: AdminRuntime,
  email: string,
  now: number,
): void {
  // The persistence of the audit of a rate limited attempt is bounded: an
  // unauthenticated attacker cannot grow the audit table without limit. The
  // global bucket caps the total and the per-account bucket keeps one account
  // from consuming the whole budget.
  const globalAudit = runtime.limiter.consume(
    "login-rate-limit-audit",
    "global",
    now,
  );
  const accountAudit = runtime.limiter.consume(
    "login-rate-limit-audit-account",
    email,
    now,
  );
  if (!globalAudit.allowed || !accountAudit.allowed) return;

  new AuditRepository(runtime.context.db).create({
    id: randomUUID(),
    actorType: "admin",
    actorId: null,
    action: "admin.login.failed",
    entityType: "administrator",
    entityId: "unknown",
    metadata: { email, reason: "rate_limited" },
  });
}
