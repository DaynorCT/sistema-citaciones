import { createPublicKey, generateKeyPairSync } from "node:crypto";
import { spawn } from "node:child_process";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  ED25519_PRIVATE_KEY_ENV_VAR,
  Ed25519EntitlementSigner,
  verifyEntitlement,
} from "@/licensing/entitlement";
import { deriveLicensePublicKey } from "@/licensing/public-key";

function runCli(privateKeyPem: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
}> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        join(process.cwd(), "node_modules/tsx/dist/cli.mjs"),
        join(process.cwd(), "src/licensing/public-key-cli.ts"),
      ],
      {
        env: {
          PATH: process.env.PATH,
          [ED25519_PRIVATE_KEY_ENV_VAR]: privateKeyPem,
        } as unknown as NodeJS.ProcessEnv,
      },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (exitCode) => resolve({ stdout, stderr, exitCode }));
  });
}

describe("license public-key CLI", () => {
  it("prints only the APK public key and never exposes the private key", async () => {
    const keyPair = generateKeyPairSync("ed25519");
    const privateKeyPem = keyPair.privateKey
      .export({ format: "pem", type: "pkcs8" })
      .toString();
    const expectedPublicKey = deriveLicensePublicKey(privateKeyPem);

    const result = await runCli(privateKeyPem);

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe(expectedPublicKey);
    expect(result.stdout).not.toContain("PRIVATE KEY");
    expect(result.stdout).not.toContain(privateKeyPem);
    expect(result.stderr).not.toContain(privateKeyPem);
    expect(result.stderr).not.toContain("PRIVATE KEY");
  });

  it("derives a key that verifies a server-signed entitlement", () => {
    const keyPair = generateKeyPairSync("ed25519");
    const privateKeyPem = keyPair.privateKey
      .export({ format: "pem", type: "pkcs8" })
      .toString();
    const publicKey = deriveLicensePublicKey(privateKeyPem);
    const signer = new Ed25519EntitlementSigner(privateKeyPem);

    const token = signer.sign({
      licenseId: "license-1",
      activationId: "activation-1",
      version: 1,
      exp: 1_800_000_000,
      offlineGraceHours: 72,
    });

    const verificationKey = createPublicKey({
      format: "jwk",
      key: { kty: "OKP", crv: "Ed25519", x: publicKey },
    });
    const verification = verifyEntitlement(token, verificationKey);

    expect(publicKey).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(verification.ok).toBe(true);
    if (verification.ok) {
      expect(verification.claims.licenseId).toBe("license-1");
      expect(verification.claims.activationId).toBe("activation-1");
    }
  });
});
