import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  createDatabase,
  type DatabaseContext,
} from "@/db/client";

export interface TestDatabase {
  context: DatabaseContext;
  cleanup(): void;
}

export function createTestDatabase(): TestDatabase {
  const directory = mkdtempSync(join(tmpdir(), "sidn-admin-web-"));
  const path = join(directory, "sidn.db");
  const context = createDatabase(path);

  return {
    context,
    cleanup() {
      context.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
}
