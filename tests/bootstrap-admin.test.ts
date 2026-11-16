import argon2 from "argon2";
import { afterEach, describe, expect, it } from "vitest";

import {
  bootstrapAdminFromEnvironment,
  bootstrapAdministrator,
} from "@/auth/bootstrap-admin";
import { administrators } from "@/db/schema";
import { runMigrations } from "@/db/migrations";
import { createTestDatabase, type TestDatabase } from "./helpers/database";

const validPassword = "A strong admin password 2025!";

describe("administrator bootstrap", () => {
  let database: TestDatabase | undefined;

  afterEach(() => {
    database?.cleanup();
    database = undefined;
  });

  it("stores a normalized administrator with an Argon2id password hash", async () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    const result = await bootstrapAdministrator(database.context.db, {
      email: " ADMIN@Example.COM ",
      name: " SIDN Administrator ",
      password: validPassword,
    });

    const stored = database.context.db
      .select()
      .from(administrators)
      .all()
      .at(0);

    expect(result.email).toBe("admin@example.com");
    expect(stored?.email).toBe("admin@example.com");
    expect(stored?.name).toBe("SIDN Administrator");
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(stored?.passwordHash).not.toContain(validPassword);
    expect(await argon2.verify(stored!.passwordHash, validPassword)).toBe(true);
  });

  it("requires explicit environment credentials and never uses a default password", async () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    await expect(
      bootstrapAdminFromEnvironment(database.context.db, {
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_NAME: "Administrator",
      }),
    ).rejects.toThrow(/ADMIN_PASSWORD/);

    expect(database.context.db.select().from(administrators).all()).toHaveLength(
      0,
    );
  });

  it("rejects weak passwords before changing stored data", async () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    await expect(
      bootstrapAdminFromEnvironment(database.context.db, {
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_NAME: "Administrator",
        ADMIN_PASSWORD: "short",
      }),
    ).rejects.toThrow(/12 characters/);

    expect(database.context.db.select().from(administrators).all()).toHaveLength(
      0,
    );
  });

  it("does not replace an existing administrator or rotate its password", async () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    await bootstrapAdministrator(database.context.db, {
      email: "admin@example.com",
      name: "Administrator",
      password: validPassword,
    });
    const first = database.context.db.select().from(administrators).get();

    await expect(
      bootstrapAdministrator(database.context.db, {
        email: "ADMIN@example.com",
        name: "Replacement Administrator",
        password: "A different strong password 2025!",
      }),
    ).rejects.toThrow(/already exists/i);

    const stored = database.context.db.select().from(administrators).all();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.passwordHash).toBe(first?.passwordHash);
    expect(stored[0]?.name).toBe("Administrator");
  });
});
