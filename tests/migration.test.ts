import { afterEach, describe, expect, it } from "vitest";

import { runMigrations } from "@/db/migrations";
import { createTestDatabase, type TestDatabase } from "./helpers/database";

const expectedTables = [
  "activation_codes",
  "activations",
  "admin_sessions",
  "administrators",
  "audit_logs",
  "licenses",
  "teachers",
];

describe("database migrations", () => {
  let database: TestDatabase | undefined;

  afterEach(() => {
    database?.cleanup();
    database = undefined;
  });

  it("enables the production-safe SQLite connection settings", () => {
    database = createTestDatabase();

    expect(
      database.context.sqlite.pragma("journal_mode", { simple: true }),
    ).toBe("wal");
    expect(
      database.context.sqlite.pragma("foreign_keys", { simple: true }),
    ).toBe(1);
    expect(
      database.context.sqlite.pragma("busy_timeout", { simple: true }),
    ).toBe(5_000);
  });

  it("creates every foundation table and is safe to apply repeatedly", () => {
    database = createTestDatabase();

    runMigrations(database.context.sqlite);
    runMigrations(database.context.sqlite);

    const tables = database.context.sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '__drizzle%'",
      )
      .all()
      .map((row) => (row as { name: string }).name);

    expect(tables).toEqual(expect.arrayContaining(expectedTables));
    expect(
      database.context.sqlite
        .prepare("SELECT COUNT(*) AS count FROM __drizzle_migrations")
        .get(),
    ).toEqual({ count: 1 });
  });

  it("creates the mobile contract columns with the required defaults and types", () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    const licenseColumns = database.context.sqlite
      .prepare("PRAGMA table_info(licenses)")
      .all() as Array<{
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
    }>;
    const activationColumns = database.context.sqlite
      .prepare("PRAGMA table_info(activations)")
      .all() as Array<{
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
    }>;

    expect(licenseColumns).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "version",
          type: "INTEGER",
          notnull: 1,
          dflt_value: "1",
        }),
        expect.objectContaining({
          name: "offline_grace_hours",
          type: "INTEGER",
          notnull: 1,
          dflt_value: "72",
        }),
      ]),
    );
    expect(activationColumns).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "last_verified_at", type: "INTEGER" }),
        expect.objectContaining({ name: "app_version", type: "TEXT" }),
        expect.objectContaining({ name: "device_name", type: "TEXT" }),
      ]),
    );

    const activationIndexes = database.context.sqlite
      .prepare("PRAGMA index_list(activations)")
      .all() as Array<{
      name: string;
      unique: number;
      partial: number;
    }>;
    expect(activationIndexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "activations_active_license_device_unique",
          unique: 1,
          partial: 1,
        }),
      ]),
    );
    expect(
      activationIndexes.some(
        (index) => index.name === "activations_license_device_unique",
      ),
    ).toBe(false);

    expect(() =>
      database!.context.sqlite
        .prepare(
          `INSERT INTO licenses
            (id, teacher_id, status, starts_at, ends_at, max_devices, offline_grace_hours)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          "license-invalid-grace",
          "missing-teacher",
          "active",
          1,
          2,
          1,
          8_761,
        ),
    ).toThrow(/constraint/i);
  });

  it("rejects invalid statuses and orphaned relationships without storing them", () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    expect(() =>
      database!.context.sqlite
        .prepare(
          `INSERT INTO administrators
            (id, email, name, password_hash, role, status)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          "admin-invalid",
          "invalid@example.com",
          "Invalid Admin",
          "$argon2id$placeholder",
          "super_admin",
          "unknown",
        ),
    ).toThrow(/constraint/i);

    expect(() =>
      database!.context.sqlite
        .prepare(
          `INSERT INTO licenses
            (id, teacher_id, status, starts_at, ends_at, max_devices)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(
          "license-orphan",
          "missing-teacher",
          "active",
          1,
          2,
          1,
        ),
    ).toThrow(/foreign key/i);

    expect(
      database!.context.sqlite
        .prepare("SELECT COUNT(*) AS count FROM administrators")
        .get(),
    ).toEqual({ count: 0 });
    expect(
      database!.context.sqlite
        .prepare("SELECT COUNT(*) AS count FROM licenses")
        .get(),
    ).toEqual({ count: 0 });
  });
});
