import {
  FixedWindowRateLimiter,
  ADMIN_LOGIN_RATE_LIMIT_POLICIES,
} from "@/lib/rate-limit";
import { parseConfiguredOrigins } from "@/http/origin";

import {
  SESSION_SECRET_ENV_VAR,
  assertSessionSecret,
} from "./session";

export interface CitacionesRuntime {
  sessionSecret: string;
  allowedOrigins: readonly string[];
  allowLocalHostFallback: boolean;
  secureCookies: boolean;
  limiter: FixedWindowRateLimiter;
  now: () => Date;
}

export function createCitacionesRuntime(options: {
  sessionSecret: string;
  allowedOrigins?: readonly string[];
  allowLocalHostFallback?: boolean;
  secureCookies?: boolean;
  limiter?: FixedWindowRateLimiter;
  now?: () => Date;
}): CitacionesRuntime {
  assertSessionSecret(options.sessionSecret);
  return {
    sessionSecret: options.sessionSecret,
    allowedOrigins: options.allowedOrigins ?? [],
    allowLocalHostFallback: options.allowLocalHostFallback ?? false,
    secureCookies: options.secureCookies ?? false,
    limiter: options.limiter ?? getSharedRateLimiter(),
    now: options.now ?? (() => new Date()),
  };
}

export function createDefaultCitacionesRuntime(
  env: Readonly<Record<string, string | undefined>> = process.env,
): CitacionesRuntime {
  const sessionSecret =
    env[SESSION_SECRET_ENV_VAR]?.trim() ??
    env.SIDN_ADMIN_SESSION_SECRET?.trim();
  if (!sessionSecret) {
    throw new Error(`${SESSION_SECRET_ENV_VAR} is required.`);
  }

  return createCitacionesRuntime({
    sessionSecret,
    allowedOrigins: parseConfiguredOrigins(env),
    allowLocalHostFallback: env.NODE_ENV !== "production",
    secureCookies: env.NODE_ENV === "production",
  });
}

const globalLimiter = globalThis as typeof globalThis & {
  citacionesRateLimiter?: FixedWindowRateLimiter;
};

function getSharedRateLimiter(): FixedWindowRateLimiter {
  globalLimiter.citacionesRateLimiter ??= new FixedWindowRateLimiter(
    ADMIN_LOGIN_RATE_LIMIT_POLICIES,
  );
  return globalLimiter.citacionesRateLimiter;
}
