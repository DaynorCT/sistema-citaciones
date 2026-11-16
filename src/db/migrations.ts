import { fileURLToPath } from "node:url";

import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import type BetterSqlite3 from "better-sqlite3";

const DEFAULT_MIGRATIONS_FOLDER = fileURLToPath(
  new URL("./migrations", import.meta.url),
);

export interface MigrationOptions {
  migrationsFolder?: string;
}

export function runMigrations(
  sqlite: BetterSqlite3.Database,
  options: MigrationOptions = {},
): void {
  const database = drizzle(sqlite);

  migrate(database, {
    migrationsFolder:
      options.migrationsFolder ?? DEFAULT_MIGRATIONS_FOLDER,
  });
}
