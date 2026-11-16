import { describe, expect, it } from "vitest";

import {
  ADMIN_LOGIN_RATE_LIMIT_POLICIES,
  FixedWindowRateLimiter,
} from "@/lib/rate-limit";

const NOW = 1_800_000_000_000;

describe("admin rate limiter", () => {
  it("applies one global bucket that ignores the client identity", () => {
    const limiter = new FixedWindowRateLimiter({
      "login-global": { limit: 3, windowMs: 60_000, scope: "global" },
      "login-account": { limit: 10, windowMs: 60_000 },
    });

    expect(limiter.consume("login-global", "1.1.1.1", NOW).allowed).toBe(true);
    expect(limiter.consume("login-global", "2.2.2.2", NOW).allowed).toBe(true);
    expect(limiter.consume("login-global", "3.3.3.3", NOW).allowed).toBe(true);

    const blocked = limiter.consume("login-global", "4.4.4.4", NOW);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("limits every account separately", () => {
    const limiter = new FixedWindowRateLimiter({
      "login-account": { limit: 2, windowMs: 60_000 },
    });

    expect(
      limiter.consume("login-account", "a@example.com", NOW).allowed,
    ).toBe(true);
    expect(
      limiter.consume("login-account", "a@example.com", NOW).allowed,
    ).toBe(true);
    expect(
      limiter.consume("login-account", "a@example.com", NOW).allowed,
    ).toBe(false);
    expect(
      limiter.consume("login-account", "b@example.com", NOW).allowed,
    ).toBe(true);
  });

  it("keeps the cardinality of the identity buckets bounded", () => {
    const limiter = new FixedWindowRateLimiter(
      { "login-account": { limit: 5, windowMs: 60_000 } },
      { maxBuckets: 3 },
    );

    for (const identity of ["a", "b", "c", "d", "e"]) {
      limiter.consume("login-account", identity, NOW);
    }

    expect(limiter.bucketCount).toBeLessThanOrEqual(3);
  });

  it("evicts the oldest bucket so a recycled identity starts with a fresh count", () => {
    const limiter = new FixedWindowRateLimiter(
      { "login-account": { limit: 1, windowMs: 60_000 } },
      { maxBuckets: 2 },
    );

    expect(limiter.consume("login-account", "a", NOW).allowed).toBe(true);
    expect(limiter.consume("login-account", "a", NOW).allowed).toBe(false);

    limiter.consume("login-account", "b", NOW);
    limiter.consume("login-account", "c", NOW);

    expect(limiter.bucketCount).toBeLessThanOrEqual(2);
    // The bucket of "a" was evicted, so its counter starts again.
    expect(limiter.consume("login-account", "a", NOW).allowed).toBe(true);
  });

  it("removes the buckets of an expired window", () => {
    const limiter = new FixedWindowRateLimiter({
      "login-account": { limit: 5, windowMs: 60_000 },
    });

    limiter.consume("login-account", "a", NOW);
    expect(limiter.bucketCount).toBe(1);

    limiter.consume("login-account", "b", NOW + 120_000);
    expect(limiter.bucketCount).toBe(1);
  });

  it("never evicts the global bucket", () => {
    const limiter = new FixedWindowRateLimiter(
      {
        "login-global": { limit: 2, windowMs: 60_000, scope: "global" },
        "login-account": { limit: 5, windowMs: 60_000 },
      },
      { maxBuckets: 2 },
    );

    limiter.consume("login-global", "any", NOW);
    for (const identity of ["a", "b", "c", "d", "e"]) {
      limiter.consume("login-account", identity, NOW);
    }

    expect(limiter.consume("login-global", "any", NOW).allowed).toBe(true);
    expect(limiter.consume("login-global", "any", NOW).allowed).toBe(false);
  });

  it("publishes a global and a per-account login policy", () => {
    expect(ADMIN_LOGIN_RATE_LIMIT_POLICIES["login-global"]?.scope).toBe(
      "global",
    );
    expect(ADMIN_LOGIN_RATE_LIMIT_POLICIES["login-account"]).toBeDefined();
    expect(ADMIN_LOGIN_RATE_LIMIT_POLICIES["login-ip"]).toBeUndefined();
  });
});
