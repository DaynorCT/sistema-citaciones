import { getDatabase, type DatabaseContext } from "@/db/client";
import { HASH_SECRET_ENV_VAR } from "@/licensing/mobile";
import { assertHashSecret } from "@/licensing/code";
import type { EntitlementSigner } from "@/licensing/entitlement";
import {
  FixedWindowRateLimiter,
  ADMIN_LOGIN_RATE_LIMIT_POLICIES,
} from "@/lib/rate-limit";

import { assertSessionSecret, ADMIN_SESSION_SECRET_ENV_VAR } from "@/auth/session";

import { parseConfiguredOrigins } from "@/http/origin";

export interface AdminRuntime {
  context: DatabaseContext;
  /** Key used to hash session tokens before they are persisted. */
  sessionSecret: string;
  /** Key used by the licensing domain to hash activation codes. */
  hashSecret: string;
  /** Origins allowed to perform cookie authenticated mutations. */
  allowedOrigins: readonly string[];
  /**
   * Allows the loopback `Host` fallback of an explicit local development.
   * It is never enabled in production: there the public origin must be
   * configured with `APP_ORIGIN` or `PUBLIC_ORIGIN`.
   */
  allowLocalHostFallback: boolean;
  /** Adds the Secure attribute to the session cookie. */
  secureCookies: boolean;
  limiter: FixedWindowRateLimiter;
  now: () => Date;
}

/**
 * The admin API never issues entitlements. The activation service requires a
 * signer, so an inert signer is injected instead of loading the entitlement
 * private key into the admin request path.
 */
export const INERT_ENTITLEMENT_SIGNER: EntitlementSigner = {
  sign() {
    throw new Error("The admin API does not sign entitlements.");
  },
};

export function createAdminRuntime(
  options: {
    context: DatabaseContext;
    sessionSecret: string;
    hashSecret: string;
    allowedOrigins?: readonly string[];
    allowLocalHostFallback?: boolean;
    secureCookies?: boolean;
    limiter?: FixedWindowRateLimiter;
    now?: () => Date;
  },
): AdminRuntime {
  assertSessionSecret(options.sessionSecret);
  assertHashSecret(options.hashSecret);

  return {
    context: options.context,
    sessionSecret: options.sessionSecret,
    hashSecret: options.hashSecret,
    allowedOrigins: options.allowedOrigins ?? [],
    allowLocalHostFallback: options.allowLocalHostFallback ?? false,
    secureCookies: options.secureCookies ?? false,
    limiter: options.limiter ?? getSharedAdminRateLimiter(),
    now: options.now ?? (() => new Date()),
  };
}

/**
 * Builds the runtime from the deployment environment. A missing secret is a
 * deployment error, so the API answers with a safe 503 instead of failing
 * with an internal error.
 */
export function createDefaultAdminRuntime(
  env: Readonly<Record<string, string | undefined>> = process.env,
): AdminRuntime {
  const sessionSecret = env[ADMIN_SESSION_SECRET_ENV_VAR]?.trim();
  if (!sessionSecret) {
    throw new Error(`${ADMIN_SESSION_SECRET_ENV_VAR} is required.`);
  }

  const hashSecret = env[HASH_SECRET_ENV_VAR]?.trim();
  if (!hashSecret) {
    throw new Error(`${HASH_SECRET_ENV_VAR} is required.`);
  }

  return createAdminRuntime({
    context: getDatabase(),
    sessionSecret,
    hashSecret,
    allowedOrigins: parseConfiguredOrigins(env),
    // The Host header is only a fallback of an explicit local development.
    // A production deployment must configure the public origin.
    allowLocalHostFallback: env.NODE_ENV !== "production",
    secureCookies: env.NODE_ENV === "production",
  });
}

const globalRateLimiter = globalThis as typeof globalThis & {
  sidnAdminRateLimiter?: FixedWindowRateLimiter;
};

export function getSharedAdminRateLimiter(): FixedWindowRateLimiter {
  globalRateLimiter.sidnAdminRateLimiter ??= new FixedWindowRateLimiter(
    ADMIN_LOGIN_RATE_LIMIT_POLICIES,
  );
  return globalRateLimiter.sidnAdminRateLimiter;
}
