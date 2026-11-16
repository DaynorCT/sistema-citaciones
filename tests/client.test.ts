import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEVELOPMENT_DATABASE_PATH,
  PRODUCTION_DATABASE_PATH,
  resolveDatabasePath,
} from "@/db/client";

describe("database path configuration", () => {
  it("uses a workspace-local development default", () => {
    expect(resolveDatabasePath({})).toBe(
      resolve(process.cwd(), DEVELOPMENT_DATABASE_PATH),
    );
  });

  it("uses the Railway persistent-volume path in production", () => {
    expect(resolveDatabasePath({ NODE_ENV: "production" })).toBe(
      PRODUCTION_DATABASE_PATH,
    );
  });

  it("honors an explicit DATABASE_PATH in every environment", () => {
    expect(
      resolveDatabasePath({
        NODE_ENV: "production",
        DATABASE_PATH: "/data/custom.db",
      }),
    ).toBe("/data/custom.db");
    expect(
      resolveDatabasePath({
        NODE_ENV: "development",
        DATABASE_PATH: "./.data/custom.db",
      }),
    ).toBe("./.data/custom.db");
  });
});
