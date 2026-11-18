import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  createLicensingFixture,
  TEST_ACTOR,
  type LicensingFixture,
} from "../helpers/licensing";

function request(code: string, installationId: string, deviceName: string) {
  return {
    code,
    installationId,
    appVersion: "1.0.0",
    deviceName,
  };
}

function expectErrorCode(action: () => unknown, code: string): void {
  let caught: unknown;
  try {
    action();
  } catch (error) {
    caught = error;
  }
  expect(caught).toMatchObject({ code });
}

describe("licensing lifecycle", () => {
  let fixture: LicensingFixture;

  beforeEach(() => {
    fixture = createLicensingFixture({ maxDevices: 2 });
  });

  afterEach(() => {
    fixture.cleanup();
  });

  it("revokes an unused code without allowing it to be redeemed", () => {
    const code = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );

    fixture.codeService.revoke(code.id, TEST_ACTOR);

    expectErrorCode(
      () => fixture.activationService.redeem(
        request(code.code, "11111111-1111-4111-8111-111111111111", "Teléfono A"),
      ),
      "INVALID_CODE",
    );
    expect(fixture.codeService.get(code.id)?.status).toBe("revoked");
    expect(fixture.auditService.list({ action: "activation_code.revoked" })).toHaveLength(1);
  });

  it("revokes and releases devices, maps their mobile status and frees a device slot", () => {
    const firstCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const secondCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const replacementCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );

    const first = fixture.activationService.redeem(
      request(firstCode.code, "11111111-1111-4111-8111-111111111111", "Teléfono A"),
    );
    const second = fixture.activationService.redeem(
      request(secondCode.code, "22222222-2222-4222-8222-222222222222", "Teléfono B"),
    );

    const revoked = fixture.activationService.revoke(first.activationId, TEST_ACTOR);
    expect(revoked.status).toBe("revoked");
    expect(fixture.activationService.getStatus(first.activationToken).status).toBe("DEVICE_REVOKED");
    expect(fixture.activationService.getStatus(second.activationToken).status).toBe("ACTIVE");

    const released = fixture.activationService.release(second.activationId, TEST_ACTOR);
    expect(released.status).toBe("released");
    expect(fixture.activationService.getStatus(second.activationToken).status).toBe("DEVICE_REVOKED");

    // Both transitions remove the device from the active count, so a replacement can use the slot.
    const replacement = fixture.activationService.redeem(
      request(
        replacementCode.code,
        "33333333-3333-4333-8333-333333333333",
        "Teléfono de reemplazo",
      ),
    );
    expect(replacement.activationId).not.toBe(first.activationId);
    expect(replacement.activationId).not.toBe(second.activationId);
    expect(fixture.activationService.getStatus(replacement.activationToken).status).toBe("ACTIVE");

    const actions = fixture.auditService.list().map((event) => event.action);
    expect(actions).toContain("activation.revoked");
    expect(actions).toContain("activation.released");
  });

  it("suspends, reactivates and finally revokes a license for every linked device", () => {
    const activeCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const secondActiveCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const blockedCode = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const activation = fixture.activationService.redeem(
      request(activeCode.code, "11111111-1111-4111-8111-111111111111", "Teléfono A"),
    );
    const secondActivation = fixture.activationService.redeem(
      request(
        secondActiveCode.code,
        "22222222-2222-4222-8222-222222222222",
        "Teléfono B",
      ),
    );

    const suspended = fixture.licenseService.suspend(fixture.licenseId, TEST_ACTOR);
    expect(suspended.status).toBe("suspended");
    expect(fixture.activationService.getStatus(activation.activationToken).status).toBe("SUSPENDED");
    expect(fixture.activationService.getStatus(secondActivation.activationToken).status).toBe("SUSPENDED");
    expectErrorCode(
      () => fixture.activationService.redeem(
        request(
          blockedCode.code,
          "22222222-2222-4222-8222-222222222222",
          "Teléfono B",
        ),
      ),
      "LICENSE_NOT_ACTIVE",
    );

    const reactivated = fixture.licenseService.reactivate(fixture.licenseId, TEST_ACTOR);
    expect(reactivated.status).toBe("active");
    expect(fixture.activationService.getStatus(activation.activationToken).status).toBe("ACTIVE");
    expect(fixture.activationService.getStatus(secondActivation.activationToken).status).toBe("ACTIVE");

    const revoked = fixture.licenseService.revoke(fixture.licenseId, TEST_ACTOR);
    expect(revoked.status).toBe("revoked");
    expect(fixture.activationService.getStatus(activation.activationToken).status).toBe("REVOKED");
    expect(fixture.activationService.getStatus(secondActivation.activationToken).status).toBe("REVOKED");
    expectErrorCode(
      () => fixture.licenseService.reactivate(fixture.licenseId, TEST_ACTOR),
      "INVALID_LICENSE_TRANSITION",
    );

    const actions = fixture.auditService.list().map((event) => event.action);
    expect(actions).toContain("license.suspended");
    expect(actions).toContain("license.reactivated");
    expect(actions).toContain("license.revoked");
  });
});
