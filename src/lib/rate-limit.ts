/**
 * Fixed-window rate limiting for the admin API.
 *
 * The limiter keeps one bucket per route and identity in memory, which fits
 * the single-replica deployment of the admin panel.
 *
 * Two properties keep the limiter safe against an attacker:
 *
 * - A policy can declare the `global` scope. A global bucket ignores the
 *   identity of the caller and is never evicted, so rotating the client
 *   address or the account never empties it.
 * - The identity buckets are bounded. The expired windows are removed and the
 *   oldest bucket is evicted when the configured maximum is reached, so the
 *   memory of the process cannot grow with the number of distinct identities.
 */

export interface RateLimitPolicy {
  limit: number;
  windowMs: number;
  /** `global` buckets ignore the identity and are never evicted. */
  scope?: "identity" | "global";
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export interface FixedWindowRateLimiterOptions {
  /** Maximum number of identity buckets kept in memory. */
  maxBuckets?: number;
}

/** Default bound of the identity buckets of the in-memory limiter. */
export const DEFAULT_MAX_RATE_LIMIT_BUCKETS = 10_000;

export class FixedWindowRateLimiter {
  readonly #buckets = new Map<string, Bucket>();
  readonly #globalBuckets = new Map<string, Bucket>();
  readonly #maxBuckets: number;

  constructor(
    private readonly policies: Readonly<Record<string, RateLimitPolicy>>,
    options: FixedWindowRateLimiterOptions = {},
  ) {
    this.#maxBuckets = Math.max(
      1,
      options.maxBuckets ?? DEFAULT_MAX_RATE_LIMIT_BUCKETS,
    );
  }

  consume(
    route: string,
    identity: string,
    now: number = Date.now(),
  ): RateLimitResult {
    const policy = this.policies[route];
    if (!policy) {
      return { allowed: true, remaining: Number.MAX_SAFE_INTEGER, retryAfterSeconds: 0 };
    }

    const isGlobal = policy.scope === "global";
    const key = isGlobal ? route : `${route}:${identity}`;
    const buckets = isGlobal ? this.#globalBuckets : this.#buckets;

    if (!isGlobal) this.#evictExpired(now);

    const existing = buckets.get(key);
    const bucket =
      !existing || existing.resetAt <= now
        ? { count: 0, resetAt: now + policy.windowMs }
        : existing;

    bucket.count += 1;
    buckets.set(key, bucket);

    if (!isGlobal) this.#enforceCapacity();

    return {
      allowed: bucket.count <= policy.limit,
      remaining: Math.max(0, policy.limit - bucket.count),
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1_000)),
    };
  }

  /**
   * Reads the state of an identity bucket without consuming it.
   *
   * The per-account budget of the login counts the failed attempts only, so
   * the handler inspects the bucket before the verification and clears it
   * after a success.
   */
  inspect(
    route: string,
    identity: string,
    now: number = Date.now(),
  ): {
    limit: number;
    count: number;
    blocked: boolean;
    retryAfterSeconds: number;
  } {
    const policy = this.policies[route];
    if (!policy) {
      return {
        limit: Number.MAX_SAFE_INTEGER,
        count: 0,
        blocked: false,
        retryAfterSeconds: 0,
      };
    }

    const bucket = this.#buckets.get(`${route}:${identity}`);
    if (!bucket || bucket.resetAt <= now) {
      return {
        limit: policy.limit,
        count: 0,
        blocked: false,
        retryAfterSeconds: Math.max(1, Math.ceil(policy.windowMs / 1_000)),
      };
    }

    return {
      limit: policy.limit,
      count: bucket.count,
      blocked: bucket.count >= policy.limit,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1_000)),
    };
  }

  /** Clears the bucket of an identity, for example after a success. */
  clearIdentity(route: string, identity: string): void {
    this.#buckets.delete(`${route}:${identity}`);
  }

  /** Number of identity buckets currently held in memory. */
  get bucketCount(): number {
    return this.#buckets.size;
  }

  reset(): void {
    this.#buckets.clear();
    this.#globalBuckets.clear();
  }

  /** Removes the buckets whose window already expired. */
  #evictExpired(now: number): void {
    for (const [key, bucket] of this.#buckets) {
      if (bucket.resetAt <= now) this.#buckets.delete(key);
    }
  }

  /** Evicts the oldest identity buckets until the bound is respected. */
  #enforceCapacity(): void {
    while (this.#buckets.size > this.#maxBuckets) {
      const oldest = this.#buckets.keys().next();
      if (oldest.done) return;
      this.#buckets.delete(oldest.value);
    }
  }
}

/**
 * Login attempts are limited by a global bucket and by a per-account bucket.
 *
 * The client address is never used as an identity: it can be spoofed through
 * `X-Forwarded-For` and it would let an attacker rotate the bucket at will.
 * The global bucket is the backstop that no rotation can empty and the
 * per-account bucket protects one account from a distributed guessing.
 */
export const ADMIN_LOGIN_RATE_LIMIT_POLICIES: Readonly<
  Record<string, RateLimitPolicy>
> = {
  "login-global": { limit: 200, windowMs: 15 * 60_000, scope: "global" },
  /**
   * The per-account budget counts the failed attempts only: a successful sign
   * in never spends it and clears the previous failures, so an administrator
   * is never locked out of its own account by its own successful logins.
   */
  "login-account": { limit: 5, windowMs: 15 * 60_000 },
  /**
   * The audit of a rate limited attempt is bounded too: the global bucket
   * caps the total number of persisted events and the per-account bucket
   * keeps one account from consuming the whole budget.
   */
  "login-rate-limit-audit": {
    limit: 20,
    windowMs: 15 * 60_000,
    scope: "global",
  },
  "login-rate-limit-audit-account": { limit: 3, windowMs: 15 * 60_000 },
};
