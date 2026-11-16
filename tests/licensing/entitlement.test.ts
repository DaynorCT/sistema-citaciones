import { generateKeyPairSync, verify } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  Ed25519EntitlementSigner,
  ENTITLEMENT_ALGORITHM,
  verifyEntitlement,
} from "@/licensing/entitlement";

function decodeJson(value: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Record<
    string,
    unknown
  >;
}

describe("Ed25519 entitlement signing", () => {
  it("produces the APK-compatible compact token and required claims", () => {
    const keyPair = generateKeyPairSync("ed25519");
    const signer = new Ed25519EntitlementSigner(
      keyPair.privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    );
    const claims = {
      licenseId: "license-1",
      activationId: "activation-1",
      version: 7,
      exp: 1_800_000_000,
      offlineGraceHours: 72,
      status: "ACTIVE" as const,
      teacherEmail: "maria@example.com",
      installationId: "11111111-1111-4111-8111-111111111111",
    };

    const token = signer.sign(claims);
    const parts = token.split(".");
    expect(parts).toHaveLength(3);

    const header = decodeJson(parts[0]);
    const payload = decodeJson(parts[1]);
    expect(header).toEqual({ alg: ENTITLEMENT_ALGORITHM, typ: "JWT" });
    expect(payload).toEqual(claims);

    const verified = verifyEntitlement(token, keyPair.publicKey);
    expect(verified).toEqual({ ok: true, claims });
  });

  it("signs the exact header.payload input and rejects tampering", () => {
    const keyPair = generateKeyPairSync("ed25519");
    const signer = new Ed25519EntitlementSigner(
      keyPair.privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
    );
    const token = signer.sign({
      licenseId: "license-1",
      activationId: "activation-1",
      version: 1,
      exp: 1_800_000_000,
      offlineGraceHours: 72,
    });
    const [header, payload, signature] = token.split(".");

    expect(
      verify(
        null,
        Buffer.from(`${header}.${payload}`, "utf8"),
        keyPair.publicKey,
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);

    const tamperedPayload = Buffer.from(
      JSON.stringify({
        licenseId: "license-2",
        activationId: "activation-1",
        version: 1,
        exp: 1_800_000_000,
        offlineGraceHours: 72,
      }),
      "utf8",
    ).toString("base64url");
    const tampered = `${header}.${tamperedPayload}.${signature}`;

    expect(verifyEntitlement(tampered, keyPair.publicKey)).toEqual({
      ok: false,
      reason: "invalid_signature",
    });
  });
});
