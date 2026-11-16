import { spawn } from "node:child_process";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { activations, auditLogs, licenses } from "@/db/schema";
import {
  createLicensingFixture,
  OTHER_INSTALLATION_ID,
  TEST_ACTOR,
  TEST_INSTALLATION_ID,
  type LicensingFixture,
} from "../helpers/licensing";

interface WorkerResult {
  ok: boolean;
  code?: string;
  activationId?: string;
  version?: number;
}

describe("licensing concurrency", () => {
  let fixture: LicensingFixture;

  beforeEach(() => {
    fixture = createLicensingFixture();
  });

  afterEach(() => {
    fixture.cleanup();
  });

  it("redeems one code concurrently into exactly one activation", async () => {
    const code = fixture.codeService.create(
      { licenseId: fixture.licenseId },
      TEST_ACTOR,
    );
    const workers = [
      runWorker(
        fixture,
        "redeem",
        {
          code: code.code,
          installationId: TEST_INSTALLATION_ID,
        },
      ),
      runWorker(
        fixture,
        "redeem",
        {
          code: code.code,
          installationId: OTHER_INSTALLATION_ID,
        },
      ),
    ];

    const results = await Promise.all(workers);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(
      results.filter((result) => !result.ok).map((result) => result.code),
    ).toEqual(["CODE_ALREADY_USED"]);
    expect(
      fixture.database.context.db.select().from(activations).all(),
    ).toHaveLength(1);
    expect(
      fixture.database.context.db
        .select()
        .from(licenses)
        .get()?.version,
    ).toBe(2);
    expect(
      fixture.database.context.db
        .select()
        .from(auditLogs)
        .all()
        .filter((event) => event.action === "activation.redeemed"),
    ).toHaveLength(1);
  });

  it("serializes concurrent license transitions without overwriting a newer version", async () => {
    fixture.database.context.sqlite.exec("BEGIN IMMEDIATE");
    const workers = [
      runWorker(fixture, "suspend", { licenseId: fixture.licenseId }),
      runWorker(fixture, "suspend", { licenseId: fixture.licenseId }),
    ];

    await new Promise((resolve) => setTimeout(resolve, 250));
    fixture.database.context.sqlite.exec("COMMIT");
    const results = await Promise.all(workers);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(
      results.filter((result) => !result.ok).map((result) => result.code),
    ).toEqual(["INVALID_LICENSE_TRANSITION"]);
    expect(
      fixture.database.context.db
        .select()
        .from(licenses)
        .get()?.version,
    ).toBe(2);
    expect(
      fixture.database.context.db
        .select()
        .from(auditLogs)
        .all()
        .filter((event) => event.action === "license.suspended"),
    ).toHaveLength(1);
  });
});

function runWorker(
  fixture: LicensingFixture,
  mode: "redeem" | "suspend",
  input: Record<string, string>,
): Promise<WorkerResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        join(process.cwd(), "node_modules/tsx/dist/cli.mjs"),
        join(process.cwd(), "tests/licensing/concurrency-worker.ts"),
        mode,
        fixture.database.context.path,
      ],
      {
        env: {
          PATH: process.env.PATH,
          SIDN_TEST_PRIVATE_KEY: fixture.privateKeyPem,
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
    child.on("close", (exitCode) => {
      if (exitCode !== 0) {
        reject(new Error(`Worker failed: ${stderr}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as WorkerResult);
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}
