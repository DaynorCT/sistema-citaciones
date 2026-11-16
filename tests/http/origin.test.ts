import { describe, expect, it } from "vitest";

import {
  APP_ORIGIN_ENV_VAR,
  assertSameOrigin,
  deriveLocalHostOrigin,
  normalizeOrigin,
  parseConfiguredOrigins,
  PUBLIC_ORIGIN_ENV_VAR,
} from "@/http/origin";
import { adminError, isAdminApiError } from "@/http/errors";

const PANEL_ORIGIN = "http://localhost:3000";

function mutation(
  headers: Record<string, string>,
  url = "http://localhost:3000/api/v1/admin/teachers",
): Request {
  return new Request(url, { method: "POST", headers });
}

function expectCrossSiteRejected(
  request: Request,
  origins: string[],
  options: { allowLocalHostFallback?: boolean } = {},
): void {
  try {
    assertSameOrigin(request, origins, options);
    throw new Error("The request should have been rejected.");
  } catch (error) {
    expect(isAdminApiError(error)).toBe(true);
    if (isAdminApiError(error)) {
      expect(error.code).toBe("CROSS_SITE_REQUEST");
    }
  }
}

describe("same-origin defense", () => {
  it("reads the configured origins from the environment", () => {
    const origins = parseConfiguredOrigins({
      [APP_ORIGIN_ENV_VAR]: "https://panel.sidn.app, https://admin.sidn.app",
      [PUBLIC_ORIGIN_ENV_VAR]: "https://www.sidn.app",
    });

    expect(origins).toEqual([
      "https://panel.sidn.app",
      "https://admin.sidn.app",
      "https://www.sidn.app",
    ]);
    expect(
      parseConfiguredOrigins({ [APP_ORIGIN_ENV_VAR]: "not-an-origin" }),
    ).toEqual([]);
  });

  it("accepts a mutation from the configured origin", () => {
    expect(() =>
      assertSameOrigin(
        mutation({ origin: PANEL_ORIGIN, "content-type": "application/json" }),
        [PANEL_ORIGIN],
      ),
    ).not.toThrow();
  });

  it("rejects a mutation from a foreign origin", () => {
    expectCrossSiteRejected(
      mutation({ origin: "https://evil.example.com" }),
      [PANEL_ORIGIN],
    );
  });

  it("rejects a null origin", () => {
    expectCrossSiteRejected(mutation({ origin: "null" }), [PANEL_ORIGIN]);
  });

  it("rejects a cross-site fetch even without an origin header", () => {
    expectCrossSiteRejected(
      mutation({ "sec-fetch-site": "cross-site" }),
      [PANEL_ORIGIN],
    );
  });

  it("rejects a same-site fetch without a verifiable origin", () => {
    expectCrossSiteRejected(
      mutation({ "sec-fetch-site": "same-site" }),
      [PANEL_ORIGIN],
    );
  });

  it("uses the loopback host header as a fallback of a local development", () => {
    expect(() =>
      assertSameOrigin(
        mutation({ origin: "http://localhost:3000", host: "localhost:3000" }),
        [],
        { allowLocalHostFallback: true },
      ),
    ).not.toThrow();

    expectCrossSiteRejected(
      mutation({ origin: "https://evil.example.com", host: "localhost:3000" }),
      [],
      { allowLocalHostFallback: true },
    );
  });

  it("never trusts a public host header as the authority", () => {
    expectCrossSiteRejected(
      mutation({ origin: "https://panel.sidn.app", host: "panel.sidn.app" }),
      [],
      { allowLocalHostFallback: true },
    );
  });

  it("fails closed in production when no origin is configured", () => {
    // A production deployment without `APP_ORIGIN` or `PUBLIC_ORIGIN` has no
    // trusted authority: every cookie authenticated mutation is rejected.
    expectCrossSiteRejected(
      mutation({ origin: "https://panel.sidn.app", host: "panel.sidn.app" }),
      [],
    );
    expectCrossSiteRejected(
      mutation({ origin: "http://localhost:3000", host: "localhost:3000" }),
      [],
    );
  });

  it("fails closed when the expected origin cannot be established", () => {
    expectCrossSiteRejected(
      mutation({ origin: "https://panel.sidn.app" }),
      [],
    );
    expectCrossSiteRejected(mutation({ "sec-fetch-site": "same-origin" }), []);
  });

  it("does not restrict safe methods", () => {
    expect(() =>
      assertSameOrigin(
        new Request("http://localhost:3000/api/v1/admin/teachers", {
          headers: { origin: "https://evil.example.com" },
        }),
        [PANEL_ORIGIN],
      ),
    ).not.toThrow();
  });

  it("normalizes the origin and rejects unsupported protocols", () => {
    expect(normalizeOrigin("https://panel.sidn.app/path?x=1")).toBe(
      "https://panel.sidn.app",
    );
    expect(normalizeOrigin("file:///etc/passwd")).toBeNull();
    expect(normalizeOrigin("not a url")).toBeNull();
  });

  it("derives the loopback host origin with the forwarded protocol", () => {
    const request = new Request("http://internal:3000/api/v1/admin/teachers", {
      headers: { host: "localhost:3000", "x-forwarded-proto": "https" },
    });

    expect(deriveLocalHostOrigin(request)).toBe("https://localhost:3000");
  });

  it("does not derive an origin from a public host", () => {
    const request = new Request("https://panel.sidn.app/api/v1/admin/teachers", {
      headers: { host: "panel.sidn.app" },
    });

    expect(deriveLocalHostOrigin(request)).toBeNull();
  });

  it("exposes a stable machine code for the rejection", () => {
    const error = adminError("CROSS_SITE_REQUEST");
    expect(error.status).toBe(403);
    expect(error.code).toBe("CROSS_SITE_REQUEST");
  });
});
