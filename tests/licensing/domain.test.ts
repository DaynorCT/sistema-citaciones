import { eq } from "drizzle-orm";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ActivationService } from "@/licensing/activation-service";
import { hashActivationCode } from "@/licensing/code";
import { LicensingError } from "@/licensing/errors";
import { verifyEntitlement } from "@/licensing/entitlement";
import {
  activationCodes,
  activations,
  auditLogs,
  licenses,
} from "@/db/schema";
import {
  createLicensingFixture,
  OTHER_INSTALLATION_ID,
  TEST_ACTOR,
  TEST_HASH_SECRET,
  TEST_INSTALLATION_ID,
  TEST_NOW,
  type LicensingFixture,
} from "../helpers/licensing";

function request(overrides: Partial<{
  code: string;
  installationId: string;
  appVersion: string;
  deviceName: string;
}> = {}) {
  return {
    code: overrides.code ?? "SIDN-ABCD-2345-6789-ABCD",
    installationId: overrides.installationId ?? TEST_INSTALLATION_ID,
    appVersion: overrides.appVersion ?? "1.0.0",
    deviceName: overrides.deviceName ?? "Samsung A54",
  };
}

describe("licensing domain", () => {
  let fixture: LicensingFixture;

  beforeEach(() => {
    fixture = createLicensingFixture();
  });

  afterEach(() => {
    fixture.cleanup();
  });

  it("creates teacher and license records with auditable repository methods", () => {
    expect(fixture.teacherService.list()).toHaveLength(1);
    expect(fixture.licenseService.list()).toHaveLength(1);
    expect(fixture.auditService.list({ action: "teacher.created" })).toHaveLength(1);
    expect(fixture.auditService.list({ action: "license.created" })).toHaveLength(1);
  });

  it("stores only a keyed activation-code hash and never persists plaintext", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const stored = fixture.codeService.get(created.id)!;

    expect(stored.codeHash).toBe(
      hashActivationCode(created.code, TEST_HASH_SECRET),
    );
    expect(stored.codeHash).not.toContain(created.code);
    expect(JSON.stringify(stored)).not.toContain(created.code);
    expect(
      JSON.stringify(
        fixture.database.context.db.select().from(auditLogs).all(),
      ),
    ).not.toContain(created.code);
  });

  it("revokes an available code without exposing or consuming its plaintext", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );

    const revoked = fixture.codeService.revoke(created.id, TEST_ACTOR);

    expect(revoked.status).toBe("revoked");
    expect(
      fixture.auditService.list({ action: "activation_code.revoked" }),
    ).toHaveLength(1);
    expectLicensingError(
      () =>
        fixture.activationService.redeem(request({ code: created.code })),
      "INVALID_CODE",
    );
  });

  it("redeems a code atomically and signs the incremented license version", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );

    const result = fixture.activationService.redeem(
      request({ code: created.code }),
    );

    expect(result.reused).toBe(false);
    expect(result.license.version).toBe(2);
    expect(result.teacher).toEqual({
      name: "María López",
      email: "maria@example.com",
    });
    expect(fixture.codeService.get(created.id)?.status).toBe("redeemed");
    expect(fixture.activationService.get(result.activationId)?.status).toBe(
      "active",
    );
    expect(fixture.licenseService.get(fixture.licenseId)?.version).toBe(2);
    expect(
      fixture.auditService.list({ action: "activation.redeemed" }),
    ).toHaveLength(1);

    const storedActivation = fixture.activationService.get(result.activationId)!;
    expect(storedActivation.accessTokenHash).not.toContain(
      result.activationToken,
    );
    const verification = verifyEntitlement(result.entitlement, fixture.publicKey);
    expect(verification.ok).toBe(true);
    if (verification.ok) {
      expect(verification.claims.version).toBe(2);
      expect(verification.claims.activationId).toBe(result.activationId);
      expect(verification.claims.licenseId).toBe(fixture.licenseId);
      expect(verification.claims.exp).toBe(
        Math.floor(
          new Date("2027-11-13T00:00:00.000Z").getTime() / 1_000,
        ),
      );
    }
  });

  it("rejects invalid and expired codes without changing stored state", async () => {
    const created = fixture.codeService.create(
      {
        licenseId: fixture.licenseId,
        expiresAt: new Date(TEST_NOW.getTime() + 1_000),
      },
      TEST_ACTOR,
    );
    const before = redemptionState(fixture);

    expectLicensingError(
      () =>
        fixture.activationService.redeem(
          request({ code: "SIDN-AAAA-AAAA-AAAA-AAAA" }),
        ),
      "INVALID_CODE",
    );

    const laterService = new ActivationService(fixture.database.context, {
      hashSecret: TEST_HASH_SECRET,
      signer: fixture.signer,
      now: () => new Date(TEST_NOW.getTime() + 2_000),
    });
    expectLicensingError(
      () => laterService.redeem(request({ code: created.code })),
      "CODE_EXPIRED",
    );

    expect(redemptionState(fixture)).toEqual(before);
  });

  it("rejects redemption for suspended, revoked, and expired licenses", async () => {
    const suspendedCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    fixture.licenseService.suspend(fixture.licenseId, TEST_ACTOR);
    const before = redemptionState(fixture);

    expectLicensingError(
      () =>
        fixture.activationService.redeem(
          request({ code: suspendedCode.code }),
        ),
      "LICENSE_NOT_ACTIVE",
    );
    expect(redemptionState(fixture)).toEqual(before);

    fixture.licenseService.reactivate(fixture.licenseId, TEST_ACTOR);
    fixture.licenseService.revoke(fixture.licenseId, TEST_ACTOR);
    expectLicensingError(
      () =>
        fixture.activationService.redeem(
          request({ code: suspendedCode.code }),
        ),
      "LICENSE_NOT_ACTIVE",
    );

    fixture.cleanup();
    fixture = createLicensingFixture({
      startsAt: new Date("2025-01-01T00:00:00.000Z"),
      endsAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    const expiredCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    expectLicensingError(
      () =>
        fixture.activationService.redeem(
          request({ code: expiredCode.code }),
        ),
      "LICENSE_EXPIRED",
    );
  });

  it("enforces the active-device limit without consuming the rejected code", async () => {
    const first = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const second = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    fixture.activationService.redeem(request({ code: first.code }));
    const before = redemptionState(fixture);

    expectLicensingError(
      () =>
        fixture.activationService.redeem(
          request({
            code: second.code,
            installationId: OTHER_INSTALLATION_ID,
          }),
        ),
      "DEVICE_LIMIT_REACHED",
    );

    expect(redemptionState(fixture)).toEqual(before);
    expect(fixture.codeService.get(second.id)?.status).toBe("available");
  });

  it("reissues the entitlement when a licensed device redeems a new code of its own license", () => {
    const first = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const second = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = fixture.activationService.redeem(request({ code: first.code }));
    const activationsBefore = fixture.database.context.db
      .select()
      .from(activations)
      .all();

    const result = fixture.activationService.redeem(
      request({ code: second.code }),
    );

    expect(result.reused).toBe(true);
    expect(result.activationId).toBe(redeemed.activationId);
    expect(result.license.version).toBe(redeemed.license.version);
    expect(
      fixture.database.context.db.select().from(activations).all(),
    ).toHaveLength(activationsBefore.length);
    expect(fixture.codeService.get(second.id)?.status).toBe("available");
    expect(fixture.licenseService.get(fixture.licenseId)?.version).toBe(
      redeemed.license.version,
    );
    const verification = verifyEntitlement(result.entitlement, fixture.publicKey);
    expect(verification.ok).toBe(true);
    if (verification.ok) {
      expect(verification.claims.activationId).toBe(redeemed.activationId);
      expect(verification.claims.installationId).toBe(TEST_INSTALLATION_ID);
      expect(verification.claims.licenseId).toBe(fixture.licenseId);
    }
  });

  it("reissues the entitlement of a licensed device without creating an activation or consuming the code", () => {
    const activated = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    fixture.activationService.redeem(request({ code: activated.code }));
    const recovery = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const activationsBefore = fixture.database.context.db
      .select()
      .from(activations)
      .all();

    const result = fixture.activationService.recover(
      request({ code: recovery.code }),
    );

    expect(
      fixture.database.context.db.select().from(activations).all(),
    ).toHaveLength(activationsBefore.length);
    expect(fixture.codeService.get(recovery.id)?.status).toBe("available");
    const verification = verifyEntitlement(result.entitlement, fixture.publicKey);
    expect(verification.ok).toBe(true);
    if (verification.ok) {
      expect(verification.claims.activationId).toBe(activationsBefore[0]!.id);
      expect(verification.claims.licenseId).toBe(fixture.licenseId);
      expect(verification.claims.installationId).toBe(TEST_INSTALLATION_ID);
    }
  });

  it("refuses a recovery code of another license without touching anything", () => {
    const activated = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    fixture.activationService.redeem(request({ code: activated.code }));
    const otroDocente = fixture.teacherService.create(
      { externalId: "teacher-external-2", displayName: "Bruno Díaz" },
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
    const before = redemptionState(fixture);

    expectLicensingError(
      () =>
        fixture.activationService.recover(
          request({ code: codigoAjeno.code }),
        ),
      "ACTIVATION_NOT_FOUND",
    );

    expect(redemptionState(fixture)).toEqual(before);
    expect(fixture.codeService.get(codigoAjeno.id)?.status).toBe("available");
  });

  it("recovers the code's license when one device holds several licenses", () => {
    const first = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    fixture.activationService.redeem(request({ code: first.code }));
    const otroDocente = fixture.teacherService.create(
      { externalId: "teacher-external-multi", displayName: "Bruno Díaz" },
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
    const codigoDeLaSegunda = fixture.codeService.create(
      { licenseId: otraLicencia.id },
      TEST_ACTOR,
    );
    fixture.activationService.redeem(request({ code: codigoDeLaSegunda.code }));

    const recovered = fixture.activationService.recover(
      request({ code: codigoDeLaSegunda.code }),
    );

    const verification = verifyEntitlement(recovered.entitlement, fixture.publicKey);
    expect(verification.ok).toBe(true);
    if (verification.ok) {
      expect(verification.claims.licenseId).toBe(otraLicencia.id);
    }
  });

  it("refuses an expired or an unknown recovery code", () => {
    const activated = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    fixture.activationService.redeem(request({ code: activated.code }));
    const expirado = fixture.codeService.create(
      {
        licenseId: fixture.licenseId,
        expiresAt: new Date(TEST_NOW.getTime() + 1_000),
      },
      TEST_ACTOR,
    );
    const laterService = new ActivationService(fixture.database.context, {
      hashSecret: TEST_HASH_SECRET,
      signer: fixture.signer,
      now: () => new Date(TEST_NOW.getTime() + 2_000),
    });

    expectLicensingError(
      () => laterService.recover(request({ code: expirado.code })),
      "CODE_EXPIRED",
    );
    expectLicensingError(
      () =>
        fixture.activationService.recover(
          request({ code: "SIDN-ZZZZ-9999-ZZZZ-9999" }),
        ),
      "INVALID_CODE",
    );
  });

  it("does not recover a device without an active activation", () => {
    const code = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );

    expectLicensingError(
      () => fixture.activationService.recover(request({ code: code.code })),
      "ACTIVATION_NOT_FOUND",
    );
  });

  it("recovers the same installation idempotently without another slot or version", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const first = fixture.activationService.redeem(request({ code: created.code }));
    const before = redemptionState(fixture);

    const recovered = fixture.activationService.redeem(
      request({ code: created.code }),
    );

    expect(recovered.reused).toBe(true);
    expect(recovered.activationId).toBe(first.activationId);
    expect(recovered.license.version).toBe(2);
    expect(
      fixture.database.context.db.select().from(activations).all(),
    ).toHaveLength(1);
    const after = redemptionState(fixture);
    expect(after.codeStatus).toBe(before.codeStatus);
    expect(after.redeemedAt).toEqual(before.redeemedAt);
    expect(after.activationCount).toBe(before.activationCount);
    expect(after.version).toBe(before.version);
    expect(after.auditCount).toBe(before.auditCount + 1);
    expect(
      fixture.auditService.list({
        action: "activation.entitlement_reissued",
      }),
    ).toHaveLength(1);
  });

  it("rejects the same redeemed code from a different installation", async () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    fixture.activationService.redeem(request({ code: created.code }));
    const before = redemptionState(fixture);

    expectLicensingError(
      () =>
        fixture.activationService.redeem(
          request({
            code: created.code,
            installationId: OTHER_INSTALLATION_ID,
          }),
        ),
      "CODE_ALREADY_USED",
    );

    expect(redemptionState(fixture)).toEqual(before);
  });

  it("rolls back code, activation, version, and audit when activation insert fails", async () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const before = redemptionState(fixture);
    fixture.database.context.sqlite.exec(`
      CREATE TRIGGER fail_activation_insert
      BEFORE INSERT ON activations
      BEGIN
        SELECT RAISE(ABORT, 'forced activation failure');
      END;
    `);

    expect(() =>
      fixture.activationService.redeem(request({ code: created.code })),
    ).toThrow(/forced activation failure/i);

    expect(redemptionState(fixture)).toEqual(before);
  });

  it("increments and audits every successful license transition", () => {
    const suspended = fixture.licenseService.suspend(fixture.licenseId, TEST_ACTOR);
    expect(suspended.version).toBe(2);
    expect(suspended.status).toBe("suspended");

    const active = fixture.licenseService.reactivate(fixture.licenseId, TEST_ACTOR);
    expect(active.version).toBe(3);
    expect(active.status).toBe("active");

    const extended = fixture.licenseService.extend(
      fixture.licenseId,
      new Date("2028-01-01T00:00:00.000Z"),
      TEST_ACTOR,
    );
    expect(extended.version).toBe(4);
    expect(extended.endsAt).toEqual(new Date("2028-01-01T00:00:00.000Z"));

    const revoked = fixture.licenseService.revoke(fixture.licenseId, TEST_ACTOR);
    expect(revoked.version).toBe(5);
    expect(revoked.status).toBe("revoked");

    expect(
      fixture.auditService.list({ entityType: "license" }).map((event) => event.action),
    ).toEqual(
      expect.arrayContaining([
        "license.suspended",
        "license.reactivated",
        "license.extended",
        "license.revoked",
      ]),
    );

    const before = fixture.licenseService.get(fixture.licenseId)!;
    const auditCount = fixture.auditService.list().length;
    expect(() =>
      fixture.licenseService.reactivate(fixture.licenseId, TEST_ACTOR),
    ).toThrow(/suspended/i);
    expect(fixture.licenseService.get(fixture.licenseId)).toEqual(before);
    expect(fixture.auditService.list()).toHaveLength(auditCount);
  });

  it("increments and audits device-policy changes for the later admin panel", () => {
    const updated = fixture.licenseService.updatePolicy(
      fixture.licenseId,
      { maxDevices: 2, offlineGraceHours: 48 },
      TEST_ACTOR,
    );

    expect(updated.version).toBe(2);
    expect(updated.maxDevices).toBe(2);
    expect(updated.offlineGraceHours).toBe(48);
    expect(
      fixture.auditService.list({ action: "license.policy_updated" }),
    ).toHaveLength(1);
  });

  it("revokes or releases a device atomically while preserving history", () => {
    const firstCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const secondCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = fixture.activationService.redeem(
      request({ code: firstCode.code }),
    );

    const released = fixture.activationService.release(
      redeemed.activationId,
      TEST_ACTOR,
    );
    expect(released.status).toBe("released");
    expect(fixture.licenseService.get(fixture.licenseId)?.version).toBe(3);
    expect(
      fixture.auditService.list({ action: "activation.released" }),
    ).toHaveLength(1);

    const rebound = fixture.activationService.redeem(
      request({
        code: secondCode.code,
        installationId: OTHER_INSTALLATION_ID,
      }),
    );
    expect(rebound.reused).toBe(false);
    expect(
      fixture.database.context.db.select().from(activations).all(),
    ).toHaveLength(2);
    expect(fixture.activationService.get(redeemed.activationId)?.status).toBe(
      "released",
    );
    expect(fixture.activationService.get(rebound.activationId)?.status).toBe(
      "active",
    );
  });

  it("looks up status by bearer token and updates last_verified_at", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = fixture.activationService.redeem(
      request({ code: created.code }),
    );

    const status = fixture.activationService.getStatus(redeemed.activationToken);

    expect(status).toEqual({
      status: "ACTIVE",
      licenseStatus: "ACTIVE",
      expiresAt: "2027-11-13T00:00:00.000Z",
      offlineGraceHours: 72,
      version: 2,
      serverTime: TEST_NOW.toISOString(),
    });
    expect(
      fixture.activationService.get(redeemed.activationId)?.lastVerifiedAt,
    ).toEqual(TEST_NOW);
  });

  it("reissues a greater signed version after revoke, license reactivate, and same-installation recovery", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = fixture.activationService.redeem(
      request({ code: created.code }),
    );
    const cachedRevocationVersion = 3;

    fixture.activationService.revoke(redeemed.activationId, TEST_ACTOR);
    const revokedStatus = fixture.activationService.getStatus(
      redeemed.activationToken,
    );
    expect(revokedStatus.status).toBe("DEVICE_REVOKED");
    expect(revokedStatus.version).toBe(cachedRevocationVersion);
    expect(
      fixture.activationService.get(redeemed.activationId)?.lastVerifiedAt,
    ).toEqual(TEST_NOW);

    fixture.licenseService.suspend(fixture.licenseId, TEST_ACTOR);
    fixture.licenseService.reactivate(fixture.licenseId, TEST_ACTOR);
    const recovered = fixture.activationService.redeem(
      request({ code: created.code }),
    );
    const verification = verifyEntitlement(
      recovered.entitlement,
      fixture.publicKey,
    );

    expect(verification.ok).toBe(true);
    if (verification.ok) {
      expect(verification.claims.version).toBeGreaterThan(
        cachedRevocationVersion,
      );
      expect(verification.claims.version).toBe(6);
    }
    expect(recovered.license.version).toBe(6);
    expect(fixture.activationService.get(redeemed.activationId)?.status).toBe(
      "active",
    );
    expect(
      fixture.auditService.list({ action: "activation.reactivated" }),
    ).toHaveLength(1);
    expect(fixture.activationService.getStatus(recovered.activationToken)).toMatchObject({
      status: "ACTIVE",
      version: 6,
    });
  });

  it("keeps a released bearer usable only to report DEVICE_REVOKED and verify it", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = fixture.activationService.redeem(
      request({ code: created.code }),
    );
    fixture.activationService.release(redeemed.activationId, TEST_ACTOR);

    expect(fixture.activationService.getStatus(redeemed.activationToken)).toMatchObject({
      status: "DEVICE_REVOKED",
      licenseStatus: "ACTIVE",
    });
    expect(
      fixture.activationService.get(redeemed.activationId)?.lastVerifiedAt,
    ).toEqual(TEST_NOW);
  });

  it("returns the authoritative current version and rejects a stale status version", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = fixture.activationService.redeem(
      request({ code: created.code }),
    );
    const entitlement = verifyEntitlement(
      redeemed.entitlement,
      fixture.publicKey,
    );
    expect(entitlement.ok).toBe(true);
    if (!entitlement.ok) return;

    fixture.licenseService.suspend(fixture.licenseId, TEST_ACTOR);
    expect(
      fixture.activationService.getStatus(redeemed.activationToken).version,
    ).toBe(3);

    fixture.database.context.db
      .update(licenses)
      .set({ version: 1 })
      .where(eq(licenses.id, fixture.licenseId))
      .run();
    expectLicensingError(
      () => fixture.activationService.getStatus(redeemed.activationToken),
      "ACTIVATION_NOT_FOUND",
    );
  });

  it("reports revoked devices with the stable status contract", () => {
    const created = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const redeemed = fixture.activationService.redeem(
      request({ code: created.code }),
    );
    fixture.activationService.revoke(redeemed.activationId, TEST_ACTOR);

    expect(fixture.activationService.getStatus(redeemed.activationToken)).toMatchObject({
      status: "DEVICE_REVOKED",
      licenseStatus: "ACTIVE",
      version: 3,
    });
  });
});

function expectLicensingError(
  action: () => unknown,
  code: LicensingError["code"],
): void {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(LicensingError);
  expect((caught as LicensingError).code).toBe(code);
}

function redemptionState(fixture: LicensingFixture) {
  const code = fixture.database.context.db
    .select()
    .from(activationCodes)
    .get();
  const license = fixture.database.context.db
    .select()
    .from(licenses)
    .where(eq(licenses.id, fixture.licenseId))
    .get();
  return {
    codeStatus: code?.status,
    redeemedAt: code?.redeemedAt,
    activationCount: fixture.database.context.db
      .select()
      .from(activations)
      .all().length,
    version: license?.version,
    auditCount: fixture.database.context.db.select().from(auditLogs).all().length,
  };
}
