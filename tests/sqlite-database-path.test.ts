import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  resolveCitacionesDatabasePath,
  sqliteSidecarPaths,
} from "@/citaciones/sqlite-database-path";

describe("resolveCitacionesDatabasePath", () => {
  it("resuelve rutas relativas desde prisma/", () => {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "file:../.data/citaciones.db";
  try {
    expect(resolveCitacionesDatabasePath()).toBe(
      path.join(process.cwd(), ".data", "citaciones.db"),
    );
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
  });

  it("incluye archivos WAL y SHM", () => {
    const base = "/tmp/citaciones.db";
    expect(sqliteSidecarPaths(base)).toEqual([
      base,
      "/tmp/citaciones.db-wal",
      "/tmp/citaciones.db-shm",
    ]);
  });
});