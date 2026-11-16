import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

import {
  drizzle,
  type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import BetterSqlite3 from "better-sqlite3";

import { schema } from "./schema";

export const PRODUCTION_DATABASE_PATH = "/data/sidn.db";
export const DEVELOPMENT_DATABASE_PATH = ".data/sidn.db";
export const SQLITE_BUSY_TIMEOUT_MS = 5_000;

export type AppDatabase = BetterSQLite3Database<typeof schema>;
export type DatabaseEnvironment = Readonly<
  Record<string, string | undefined>
>;

export interface DatabaseContext {
  sqlite: BetterSqlite3.Database;
  db: AppDatabase;
  path: string;
  close(): void;
}

export function resolveDatabasePath(
  env: DatabaseEnvironment = process.env,
): string {
  const configuredPath = env.DATABASE_PATH?.trim();

  if (configuredPath) {
    if (configuredPath === ":memory:") {
      return configuredPath;
    }

    return configuredPath;
  }

  if (env.NODE_ENV === "production") {
    return PRODUCTION_DATABASE_PATH;
  }

  return resolve(process.cwd(), DEVELOPMENT_DATABASE_PATH);
}

export function createDatabase(
  databasePath: string = resolveDatabasePath(),
): DatabaseContext {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const sqlite = new BetterSqlite3(databasePath);
  sqlite.pragma(`busy_timeout = ${SQLITE_BUSY_TIMEOUT_MS}`);
  sqlite.pragma("foreign_keys = ON");

  if (databasePath !== ":memory:") {
    sqlite.pragma("journal_mode = WAL");
  }

  const db = drizzle(sqlite, { schema });

  return {
    sqlite,
    db,
    path: databasePath,
    close: () => sqlite.close(),
  };
}

let sharedDatabase: DatabaseContext | undefined;

export function getDatabase(): DatabaseContext {
  if (!sharedDatabase) {
    sharedDatabase = createDatabase();
  }

  return sharedDatabase;
}
