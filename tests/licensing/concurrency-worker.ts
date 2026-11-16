import { createDatabase } from "../../src/db/client";
import { ActivationService } from "../../src/licensing/activation-service";
import { Ed25519EntitlementSigner } from "../../src/licensing/entitlement";
import { LicenseService } from "../../src/licensing/license-service";

const TEST_NOW = new Date("2026-11-13T12:00:00.000Z");
const TEST_HASH_SECRET =
  "sidn-test-only-hmac-secret-32-bytes-minimum-value";
const TEST_ACTOR = { type: "admin", id: "admin-1" } as const;

async function readInput(): Promise<Record<string, string>> {
  let value = "";
  for await (const chunk of process.stdin) value += String(chunk);
  return JSON.parse(value) as Record<string, string>;
}

async function main(): Promise<void> {
  const mode = process.argv[2];
  const input = await readInput();
  const context = createDatabase(process.argv[3]);

  try {
    if (mode === "redeem") {
      const signer = new Ed25519EntitlementSigner(
        process.env.SIDN_TEST_PRIVATE_KEY ?? "",
      );
      const service = new ActivationService(context, {
        hashSecret: TEST_HASH_SECRET,
        signer,
        now: () => TEST_NOW,
      });
      const result = service.redeem({
        code: input.code,
        installationId: input.installationId,
        appVersion: "1.0.0",
        deviceName: "Concurrency Device",
      });
      process.stdout.write(
        JSON.stringify({ ok: true, activationId: result.activationId }),
      );
      return;
    }

    if (mode === "suspend") {
      const service = new LicenseService(context, { now: () => TEST_NOW });
      const license = service.suspend(input.licenseId, TEST_ACTOR);
      process.stdout.write(
        JSON.stringify({ ok: true, version: license.version }),
      );
      return;
    }

    throw new Error("Unknown worker mode.");
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "INTERNAL";
    process.stdout.write(JSON.stringify({ ok: false, code }));
  } finally {
    context.close();
  }
}

await main();
