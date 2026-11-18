import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as defaultRedeemRoute } from "@/app/api/v1/mobile/activations/redeem/route";
import { verifyEntitlement } from "@/licensing/entitlement";
import {
  handleRecover,
  handleRedeem,
  handleStatus,
  type MobileRuntime,
} from "@/licensing/mobile";
import { InMemoryRateLimiter } from "@/licensing/rate-limit";
import {
  createLicensingFixture,
  TEST_ACTOR,
  TEST_HASH_SECRET,
  TEST_INSTALLATION_ID,
  TEST_NOW,
  type LicensingFixture,
} from "../helpers/licensing";

const permissivePolicies = {
  "redeem-global": { limit: 100, windowMs: 60_000, scope: "global" as const },
  "redeem-code": { limit: 100, windowMs: 60_000 },
  "redeem-installation": { limit: 100, windowMs: 60_000 },
  "recover-global": { limit: 100, windowMs: 60_000, scope: "global" as const },
  "recover-code": { limit: 100, windowMs: 60_000 },
  "recover-installation": { limit: 100, windowMs: 60_000 },
  "status-global": { limit: 100, windowMs: 60_000, scope: "global" as const },
  "status-token": { limit: 100, windowMs: 60_000 },
};

describe("mobile licensing API", () => {
  let fixture: LicensingFixture;

  beforeEach(() => {
    fixture = createLicensingFixture();
  });

  afterEach(() => {
    fixture.cleanup();
    vi.unstubAllEnvs();
  });

  it("returns exactly the documented redeem and status response shapes", async () => {
    const runtime = createRuntime(fixture);
    const code = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );

    const redeemResponse = await handleRedeem(
      redeemRequest(code.code),
      runtime,
    );
    const redeemBody = (await redeemResponse.json()) as Record<string, unknown>;

    expect(redeemResponse.status).toBe(200);
    expect(Object.keys(redeemBody).sort()).toEqual([
      "activationToken",
      "entitlement",
      "license",
      "teacher",
    ]);
    expect(redeemBody.teacher).toEqual({
      name: "María López",
      email: "maria@example.com",
    });
    expect(redeemBody.license).toEqual({
      expiresAt: "2027-11-13T00:00:00.000Z",
      offlineGraceHours: 72,
      version: 2,
    });
    expect(redeemResponse.headers.get("cache-control")).toBe("no-store");

    const entitlement = verifyEntitlement(
      String(redeemBody.entitlement),
      fixture.publicKey,
    );
    expect(entitlement.ok).toBe(true);
    if (!entitlement.ok) return;

    const statusResponse = await handleStatus(
      new Request("http://localhost/api/v1/mobile/activations/status", {
        headers: { authorization: `Bearer ${String(redeemBody.activationToken)}` },
      }),
      runtime,
    );
    const statusBody = (await statusResponse.json()) as Record<string, unknown>;

    expect(statusResponse.status).toBe(200);
    expect(Object.keys(statusBody).sort()).toEqual([
      "expiresAt",
      "licenseStatus",
      "offlineGraceHours",
      "serverTime",
      "status",
      "version",
    ]);
    expect(statusBody.version).toBe(entitlement.claims.version);
    expect(statusBody.status).toBe("ACTIVE");
    expect(statusBody.licenseStatus).toBe("ACTIVE");
    expect(statusResponse.headers.get("cache-control")).toBe("no-store");
  });

  it("enforces a suspended license on direct mobile API calls", async () => {
    const runtime = createRuntime(fixture);
    const activeCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = await handleRedeem(
      redeemRequest(activeCode.code),
      runtime,
    );
    const redeemedBody = (await redeemed.json()) as { activationToken: string };
    expect(redeemed.status).toBe(200);

    fixture.licenseService.suspend(fixture.licenseId, TEST_ACTOR);

    const status = await handleStatus(
      statusRequest(redeemedBody.activationToken),
      runtime,
    );
    const statusBody = (await status.json()) as {
      status: string;
      licenseStatus: string;
      version: number;
    };
    expect(status.status).toBe(200);
    expect(statusBody.status).toBe("SUSPENDED");
    expect(statusBody.licenseStatus).toBe("SUSPENDED");
    expect(statusBody.version).toBe(3);

    const recovery = await handleRecover(
      recoverRequest(activeCode.code),
      runtime,
    );
    expect(recovery.status).toBe(403);
    expect(await recovery.json()).toEqual({ code: "LICENSE_NOT_ACTIVE" });

    const unusedCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redemption = await handleRedeem(
      redeemRequest(unusedCode.code),
      runtime,
    );
    expect(redemption.status).toBe(403);
    expect(await redemption.json()).toEqual({ code: "LICENSE_NOT_ACTIVE" });

    fixture.licenseService.reactivate(fixture.licenseId, TEST_ACTOR);
    const recovered = await handleRecover(
      recoverRequest(activeCode.code),
      runtime,
    );
    expect(recovered.status).toBe(200);
  });

  it("returns stable errors for unknown keys, invalid codes, and missing tokens", async () => {
    const runtime = createRuntime(fixture);
    const unknownKey = await handleRedeem(
      new Request("http://localhost/api/v1/mobile/activations/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...validRequestBody(),
          password: "must-never-be-accepted",
        }),
      }),
      runtime,
    );
    expect(unknownKey.status).toBe(400);
    expect(await unknownKey.json()).toEqual({ code: "INVALID_CODE" });
    expect(unknownKey.headers.get("cache-control")).toBe("no-store");

    const invalidCode = await handleRedeem(
      redeemRequest("SIDN-AAAA-AAAA-AAAA-AAAA"),
      runtime,
    );
    expect(invalidCode.status).toBe(400);
    expect(await invalidCode.json()).toEqual({ code: "INVALID_CODE" });

    const missingToken = await handleStatus(
      new Request("http://localhost/api/v1/mobile/activations/status"),
      runtime,
    );
    expect(missingToken.status).toBe(404);
    expect(await missingToken.json()).toEqual({
      code: "ACTIVATION_NOT_FOUND",
    });
    expect(missingToken.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects an oversized body from content-length before reading the stream", async () => {
    const runtime = createRuntime(fixture);
    let readerRequested = false;
    const request = {
      headers: new Headers({
        "content-type": "application/json",
        "content-length": "17000",
      }),
      body: {
        getReader() {
          readerRequested = true;
          throw new Error("The body must not be read.");
        },
      },
    } as unknown as Request;

    const response = await handleRedeem(request, runtime);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: "INVALID_CODE" });
    expect(readerRequested).toBe(false);
  });

  it("enforces the streaming body-size guard when content-length is absent", async () => {
    const runtime = createRuntime(fixture);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("x".repeat(17_000)));
        controller.close();
      },
    });

    const response = await handleRedeem(
      new Request("http://localhost/api/v1/mobile/activations/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        duplex: "half",
      } as RequestInit & { duplex: "half" }),
      runtime,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: "INVALID_CODE" });
  });

  it("rate-limits status calls by a global bucket and by the token identity", async () => {
    const limiter = new InMemoryRateLimiter({
      "redeem-global": { limit: 100, windowMs: 60_000, scope: "global" },
      "redeem-code": { limit: 100, windowMs: 60_000 },
      "redeem-installation": { limit: 100, windowMs: 60_000 },
      "status-global": { limit: 3, windowMs: 60_000, scope: "global" },
      "status-token": { limit: 1, windowMs: 60_000 },
    });
    const runtime = createRuntime(fixture, limiter);
    const code = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = fixture.activationService.redeem({
      ...validRequestBody(),
      code: code.code,
    });

    const first = await handleStatus(
      statusRequest(redeemed.activationToken),
      runtime,
    );
    expect(first.status).toBe(200);

    const sameToken = await handleStatus(
      statusRequest(redeemed.activationToken),
      runtime,
    );
    expect(sameToken.status).toBe(429);
    expect(await sameToken.json()).toEqual({ code: "RATE_LIMITED" });

    const otherToken = await handleStatus(statusRequest("another-token"), runtime);
    expect(otherToken.status).toBe(404);
    expect(await otherToken.json()).toEqual({
      code: "ACTIVATION_NOT_FOUND",
    });

    const globalExhausted = await handleStatus(
      statusRequest("third-token"),
      runtime,
    );
    expect(globalExhausted.status).toBe(429);
    expect(await globalExhausted.json()).toEqual({ code: "RATE_LIMITED" });
  });

  it("rate-limits redemption attempts with the stable mobile error code", async () => {
    const limiter = new InMemoryRateLimiter({
      "redeem-global": { limit: 100, windowMs: 60_000, scope: "global" },
      "redeem-code": { limit: 1, windowMs: 60_000 },
      "redeem-installation": { limit: 100, windowMs: 60_000 },
      "status-global": { limit: 100, windowMs: 60_000, scope: "global" },
      "status-token": { limit: 100, windowMs: 60_000 },
    });
    const runtime = createRuntime(fixture, limiter);

    const first = await handleRedeem(
      redeemRequest("SIDN-AAAA-AAAA-AAAA-AAAA"),
      runtime,
    );
    expect(first.status).toBe(400);

    const second = await handleRedeem(
      redeemRequest("SIDN-AAAA-AAAA-AAAA-AAAA"),
      runtime,
    );
    expect(second.status).toBe(429);
    expect(await second.json()).toEqual({ code: "RATE_LIMITED" });
    expect(second.headers.get("retry-after")).toBeTruthy();
  });

  it("never trusts the client address to identify a redemption attempt", async () => {
    const limiter = new InMemoryRateLimiter({
      "redeem-global": { limit: 100, windowMs: 60_000, scope: "global" },
      "redeem-code": { limit: 1, windowMs: 60_000 },
      "redeem-installation": { limit: 100, windowMs: 60_000 },
      "status-global": { limit: 100, windowMs: 60_000, scope: "global" },
      "status-token": { limit: 100, windowMs: 60_000 },
    });
    const runtime = createRuntime(fixture, limiter);

    const first = await handleRedeem(
      redeemRequest("SIDN-AAAA-AAAA-AAAA-AAAA", "1.1.1.1"),
      runtime,
    );
    expect(first.status).toBe(400);

    // The address rotates, but the attempt is still the same code: the
    // budget of the code is not emptied by a spoofed header.
    const rotated = await handleRedeem(
      redeemRequest("SIDN-AAAA-AAAA-AAAA-AAAA", "2.2.2.2"),
      runtime,
    );
    expect(rotated.status).toBe(429);
    expect(await rotated.json()).toEqual({ code: "RATE_LIMITED" });

    // Another code has its own budget: the address does not block it.
    const otherCode = await handleRedeem(
      redeemRequest("SIDN-BBBB-BBBB-BBBB-BBBB", "2.2.2.2"),
      runtime,
    );
    expect(otherCode.status).toBe(400);
    expect(await otherCode.json()).toEqual({ code: "INVALID_CODE" });
  });

  it("returns exactly the documented recovery response shape and no new token", async () => {
    const runtime = createRuntime(fixture);
    const activated = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    await handleRedeem(redeemRequest(activated.code), runtime);
    const recovery = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );

    const response = await handleRecover(
      recoverRequest(recovery.code),
      runtime,
    );
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(Object.keys(body).sort()).toEqual([
      "entitlement",
      "license",
      "teacher",
    ]);
    expect(body.teacher).toEqual({
      name: "María López",
      email: "maria@example.com",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    const entitlement = verifyEntitlement(
      String(body.entitlement),
      fixture.publicKey,
    );
    expect(entitlement.ok).toBe(true);
    if (entitlement.ok) {
      expect(entitlement.claims.licenseId).toBe(fixture.licenseId);
      expect(entitlement.claims.installationId).toBe(TEST_INSTALLATION_ID);
    }
  });

  it("refuses a recovery code of another license with the stable error code", async () => {
    const runtime = createRuntime(fixture);
    const activated = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    await handleRedeem(redeemRequest(activated.code), runtime);
    const otroDocente = fixture.teacherService.create(
      { externalId: "teacher-external-9", displayName: "Bruno Díaz" },
      TEST_ACTOR,
    );
    const otraLicencia = fixture.licenseService.create(
      {
        teacherId: otroDocente.id,
        startsAt: new Date("2026-01-01T00:00:00.000Z"),
        endsAt: new Date("2027-11-13T00:00:00.000Z"),
        maxDevices: 1,
        offlineGraceHours: 72,
      },
      TEST_ACTOR,
    );
    const codigoAjeno = fixture.codeService.create(
      { licenseId: otraLicencia.id },
      TEST_ACTOR,
    );

    const response = await handleRecover(
      recoverRequest(codigoAjeno.code),
      runtime,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ code: "ACTIVATION_NOT_FOUND" });
  });

  it("returns a safe service-unavailable response when server secrets are missing", async () => {
    vi.stubEnv("SIDN_LICENSE_HASH_SECRET", "");
    vi.stubEnv("SIDN_LICENSE_PRIVATE_KEY", "");

    const response = await defaultRedeemRoute(
      new Request("http://localhost/api/v1/mobile/activations/redeem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validRequestBody()),
      }),
    );
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(503);
    expect(body).toEqual({ error: "Service unavailable" });
    expect(JSON.stringify(body)).not.toContain("SIDN_LICENSE");
    expect(JSON.stringify(body)).not.toContain("required");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

function createRuntime(
  fixture: LicensingFixture,
  limiter = new InMemoryRateLimiter(permissivePolicies),
): MobileRuntime {
  return {
    context: fixture.database.context,
    hashSecret: TEST_HASH_SECRET,
    signer: fixture.signer,
    limiter,
    now: () => TEST_NOW,
  };
}

function validRequestBody() {
  return {
    code: "SIDN-ABCD-2345-6789-ABCD",
    installationId: TEST_INSTALLATION_ID,
    appVersion: "1.0.0",
    deviceName: "Samsung A54",
  };
}

function redeemRequest(code: string, ip?: string): Request {
  return new Request("http://localhost/api/v1/mobile/activations/redeem", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(ip ? { "x-forwarded-for": ip } : {}),
    },
    body: JSON.stringify({ ...validRequestBody(), code }),
  });
}

function recoverRequest(code: string, ip?: string): Request {
  return new Request("http://localhost/api/v1/mobile/activations/recover", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(ip ? { "x-forwarded-for": ip } : {}),
    },
    body: JSON.stringify({ ...validRequestBody(), code }),
  });
}

function statusRequest(token: string, ip?: string): Request {
  return new Request("http://localhost/api/v1/mobile/activations/status", {
    headers: {
      authorization: `Bearer ${token}`,
      ...(ip ? { "x-forwarded-for": ip } : {}),
    },
  });
}
