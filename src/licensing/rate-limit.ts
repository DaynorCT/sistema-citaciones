export interface RateLimitPolicy {
  limit: number;
  windowMs: number;
  /**
   * A `global` bucket ignores the identity of the caller and is never
   * evicted, so rotating the identity cannot empty it.
   */
  scope?: "identity" | "global";
}

/** Known routes of the mobile API limiter. */
export type RateLimitedRoute =
  | "redeem-global"
  | "redeem-code"
  | "redeem-installation"
  | "recover-global"
  | "recover-code"
  | "recover-installation"
  | "status-global"
  | "status-token";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/** Default bound of the identity buckets of the in-memory limiter. */
export const DEFAULT_MAX_RATE_LIMIT_BUCKETS = 10_000;

/**
 * In-memory fixed-window limiter for the single-process deployment.
 *
 * The identity of a bucket is never derived from the client address: the
 * address is spoofable through a header and it would let an attacker rotate
 * the bucket at will. The identities are fingerprints computed by the server
 * (the code, the installation and the activation token) and the global
 * buckets are the backstop that no rotation can empty.
 *
 * The identity buckets are bounded: the expired windows are removed and the
 * oldest bucket is evicted when the configured maximum is reached, so the
 * memory of the process cannot grow with the number of distinct identities.
 */
export class InMemoryRateLimiter {
  readonly #buckets = new Map<string, Bucket>();
  readonly #globalBuckets = new Map<string, Bucket>();
  readonly #maxBuckets: number;

  constructor(
    private readonly policies: Readonly<Record<string, RateLimitPolicy>>,
    options: { maxBuckets?: number } = {},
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
      return {
        allowed: true,
        remaining: Number.MAX_SAFE_INTEGER,
        retryAfterSeconds: 0,
      };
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

  reset(): void {
    this.#buckets.clear();
    this.#globalBuckets.clear();
  }

  /** Number of identity buckets currently held in memory. */
  get bucketCount(): number {
    return this.#buckets.size;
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
 * Default policies of the public mobile API.
 *
 * - The global buckets bound the total work of the endpoint. No rotation of
 *   the identity of the caller can empty them.
 * - The per-code bucket bounds the attempts against one activation code.
 * - The per-installation bucket bounds the attempts of one device.
 * - The per-token bucket bounds the status calls of one activation.
 */
export const DEFAULT_MOBILE_RATE_LIMIT_POLICIES: Readonly<
  Record<string, RateLimitPolicy>
> = {
  "redeem-global": { limit: 120, windowMs: 60_000, scope: "global" },
  "redeem-code": { limit: 10, windowMs: 15 * 60_000 },
  "redeem-installation": { limit: 10, windowMs: 60_000 },
  "recover-global": { limit: 60, windowMs: 60_000, scope: "global" },
  "recover-code": { limit: 10, windowMs: 15 * 60_000 },
  "recover-installation": { limit: 10, windowMs: 60_000 },
  "status-global": { limit: 600, windowMs: 60_000, scope: "global" },
  "status-token": { limit: 120, windowMs: 60_000 },
};
