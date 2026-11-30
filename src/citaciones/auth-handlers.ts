import { PASSWORD_MAX_LENGTH } from "@/auth/password";
import { isAdminApiError, adminError } from "@/http/errors";
import { readOptionalJsonBody } from "@/http/json";
import { jsonResponse } from "@/http/responses";
import { optionalEmail } from "@/admin/validation";

import { requireUsuarioSession } from "./guard";
import { runCitacionesRequest } from "./runner";
import type { CitacionesRuntime } from "./runtime";
import {
  buildClearedSessionCookie,
  buildSessionCookie,
  readSessionCookie,
} from "./session";
import { UsuarioAuthService } from "./usuario-auth-service";
import { UsuarioSessionService } from "./usuario-session-service";
import { serializeUsuario } from "./usuario-serializer";

export async function handleCitacionesLogin(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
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
    const globalLimit = runtime.limiter.consume("login-global", "global", now);
    if (!globalLimit.allowed) {
      throw rateLimitedError(globalLimit.retryAfterSeconds);
    }

    const account = runtime.limiter.inspect("login-account", email, now);
    if (account.blocked) {
      throw rateLimitedError(account.retryAfterSeconds);
    }

    const auth = new UsuarioAuthService({
      sessionSecret: runtime.sessionSecret,
      now: runtime.now,
    });

    try {
      const result = await auth.login({ email, password });
      runtime.limiter.clearIdentity("login-account", email);

      const maxAgeSeconds = Math.max(
        0,
        Math.floor(
          (result.expiresAt.getTime() - runtime.now().getTime()) / 1_000,
        ),
      );

      return jsonResponse(
        {
          administrator: serializeUsuario(result.usuario),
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
    } catch (error) {
      if (isAdminApiError(error) && error.code === "INVALID_CREDENTIALS") {
        const failure = runtime.limiter.consume("login-account", email, now);
        if (!failure.allowed) {
          throw rateLimitedError(failure.retryAfterSeconds);
        }
      }
      throw error;
    }
  });
}

export async function handleCitacionesLogout(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const token = readSessionCookie(request);
    if (token) {
      const sessions = new UsuarioSessionService(
        runtime.sessionSecret,
        runtime.now,
      );
      const resolution = await sessions.resolve(token);
      if (resolution.ok) {
        const auth = new UsuarioAuthService({
          sessionSecret: runtime.sessionSecret,
          now: runtime.now,
        });
        await auth.logout(resolution.session.id);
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

export async function handleCitacionesMe(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);

    return jsonResponse({
      administrator: serializeUsuario(auth.usuario),
      permissions: [...auth.permissions],
      session: {
        id: auth.session.id,
        expiresAt: auth.session.expiraEn.toISOString(),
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
