import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";

import { runMigrations } from "@/db/migrations";
import {
  activationCodes,
  activations,
  administrators,
  auditLogs,
  licenses,
  teachers,
} from "@/db/schema";
import { createTestDatabase, type TestDatabase } from "./helpers/database";

describe("Drizzle schema foundation", () => {
  let database: TestDatabase | undefined;

  afterEach(() => {
    database?.cleanup();
    database = undefined;
  });

  it("persists the linked foundation records with generated timestamps", () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    database.context.db
      .insert(administrators)
      .values({
        id: "admin-1",
        email: "admin@example.com",
        name: "Administrator",
        passwordHash: "$argon2id$placeholder",
        role: "super_admin",
        status: "active",
      })
      .run();

    database.context.db
      .insert(teachers)
      .values({
        id: "teacher-1",
        externalId: "teacher-external-1",
        email: "teacher@example.com",
        displayName: "Teacher One",
        status: "active",
      })
      .run();

    database.context.db
      .insert(licenses)
      .values({
        id: "license-1",
        teacherId: "teacher-1",
        status: "active",
        startsAt: new Date("2025-01-01T00:00:00.000Z"),
        endsAt: new Date("2026-01-01T00:00:00.000Z"),
        maxDevices: 1,
      })
      .run();

    database.context.db
      .insert(activationCodes)
      .values({
        id: "code-1",
        licenseId: "license-1",
        codeHash: "code-hash-1",
        status: "available",
        expiresAt: new Date("2025-12-01T00:00:00.000Z"),
      })
      .run();

    database.context.db
      .insert(activations)
      .values({
        id: "activation-1",
        licenseId: "license-1",
        activationCodeId: "code-1",
        teacherId: "teacher-1",
        deviceIdHash: "device-hash-1",
        accessTokenHash: "token-hash-1",
        status: "active",
        activatedAt: new Date("2025-02-01T00:00:00.000Z"),
        lastVerifiedAt: new Date("2025-02-02T00:00:00.000Z"),
        appVersion: "1.2.3",
        deviceName: "Teacher tablet",
      })
      .run();

    database.context.db
      .update(activationCodes)
      .set({
        status: "redeemed",
        redeemedAt: new Date("2025-02-01T00:00:00.000Z"),
      })
      .where(eq(activationCodes.id, "code-1"))
      .run();

    database.context.db
      .insert(auditLogs)
      .values({
        id: "audit-1",
        actorType: "admin",
        actorId: "admin-1",
        action: "license.created",
        entityType: "license",
        entityId: "license-1",
        metadata: JSON.stringify({ source: "test" }),
      })
      .run();

    const administrator = database.context.db
      .select()
      .from(administrators)
      .where(eq(administrators.id, "admin-1"))
      .get();
    const license = database.context.db
      .select()
      .from(licenses)
      .where(eq(licenses.id, "license-1"))
      .get();
    const activation = database.context.db
      .select()
      .from(activations)
      .where(eq(activations.id, "activation-1"))
      .get();
    const activationCode = database.context.db
      .select()
      .from(activationCodes)
      .where(eq(activationCodes.id, "code-1"))
      .get();

    expect(administrator?.createdAt).toBeInstanceOf(Date);
    expect(license?.version).toBe(1);
    expect(license?.offlineGraceHours).toBe(72);
    expect(activation?.activatedAt).toEqual(
      new Date("2025-02-01T00:00:00.000Z"),
    );
    expect(activation?.lastVerifiedAt).toEqual(
      new Date("2025-02-02T00:00:00.000Z"),
    );
    expect(activation?.appVersion).toBe("1.2.3");
    expect(activation?.deviceName).toBe("Teacher tablet");
    expect(activationCode?.status).toBe("redeemed");
    expect(activationCode?.redeemedAt).toEqual(
      new Date("2025-02-01T00:00:00.000Z"),
    );
  });

  it("enforces unique identities and one active activation per licensed device", () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    database.context.db
      .insert(administrators)
      .values({
        id: "admin-1",
        email: "admin@example.com",
        name: "Administrator",
        passwordHash: "$argon2id$placeholder",
        role: "super_admin",
        status: "active",
      })
      .run();

    expect(() =>
      database!.context.db
        .insert(administrators)
        .values({
          id: "admin-2",
          email: "ADMIN@example.com",
          name: "Second Administrator",
          passwordHash: "$argon2id$placeholder",
          role: "admin",
          status: "active",
        })
        .run(),
    ).toThrow();

    database.context.db
      .insert(teachers)
      .values({
        id: "teacher-1",
        externalId: "teacher-external-1",
        email: "teacher@example.com",
        displayName: "Teacher One",
        status: "active",
      })
      .run();

    database.context.db
      .insert(licenses)
      .values({
        id: "license-1",
        teacherId: "teacher-1",
        status: "active",
        startsAt: new Date("2025-01-01T00:00:00.000Z"),
        endsAt: new Date("2026-01-01T00:00:00.000Z"),
        maxDevices: 1,
      })
      .run();

    const activation = {
      id: "activation-1",
      licenseId: "license-1",
      teacherId: "teacher-1",
      deviceIdHash: "device-hash-1",
      accessTokenHash: "token-hash-1",
      status: "active" as const,
      activatedAt: new Date("2025-02-01T00:00:00.000Z"),
    };

    database.context.db.insert(activations).values(activation).run();

    expect(() =>
      database!.context.db
        .insert(activations)
        .values({
          ...activation,
          id: "activation-2",
          accessTokenHash: "token-hash-2",
        })
        .run(),
    ).toThrow();

    expect(
      database!.context.db.select().from(administrators).all(),
    ).toHaveLength(1);
    expect(database!.context.db.select().from(activations).all()).toHaveLength(1);
  });

  it("allows a released device to be rebound while retaining its history", () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    database.context.db
      .insert(teachers)
      .values({
        id: "teacher-1",
        externalId: "teacher-external-1",
        displayName: "Teacher One",
        status: "active",
      })
      .run();

    database.context.db
      .insert(licenses)
      .values({
        id: "license-1",
        teacherId: "teacher-1",
        status: "active",
        startsAt: new Date("2025-01-01T00:00:00.000Z"),
        endsAt: new Date("2026-01-01T00:00:00.000Z"),
        maxDevices: 1,
      })
      .run();

    for (const [id, codeHash] of [
      ["code-1", "code-hash-1"],
      ["code-2", "code-hash-2"],
    ]) {
      database.context.db
        .insert(activationCodes)
        .values({
          id,
          licenseId: "license-1",
          codeHash,
          status: "available",
          expiresAt: new Date("2025-12-01T00:00:00.000Z"),
        })
        .run();
    }

    database.context.db
      .insert(activations)
      .values({
        id: "activation-1",
        licenseId: "license-1",
        activationCodeId: "code-1",
        teacherId: "teacher-1",
        deviceIdHash: "device-hash-1",
        accessTokenHash: "token-hash-1",
        status: "active",
        activatedAt: new Date("2025-02-01T00:00:00.000Z"),
      })
      .run();

    database.context.db
      .update(activations)
      .set({
        status: "released",
        releasedAt: new Date("2025-03-01T00:00:00.000Z"),
      })
      .where(eq(activations.id, "activation-1"))
      .run();

    database.context.db
      .insert(activations)
      .values({
        id: "activation-2",
        licenseId: "license-1",
        activationCodeId: "code-2",
        teacherId: "teacher-1",
        deviceIdHash: "device-hash-1",
        accessTokenHash: "token-hash-2",
        status: "active",
        activatedAt: new Date("2025-04-01T00:00:00.000Z"),
      })
      .run();

    const stored = database.context.db.select().from(activations).all();
    expect(stored).toHaveLength(2);
    expect(
      stored.find((record) => record.id === "activation-1")?.status,
    ).toBe("released");
    expect(
      stored.find((record) => record.id === "activation-1")?.releasedAt,
    ).toEqual(new Date("2025-03-01T00:00:00.000Z"));
    expect(
      stored.find((record) => record.id === "activation-2")?.status,
    ).toBe("active");
  });

  it("keeps activation codes single-use and distinguishes revoked from released devices", () => {
    database = createTestDatabase();
    runMigrations(database.context.sqlite);

    database.context.db
      .insert(teachers)
      .values({
        id: "teacher-1",
        externalId: "teacher-external-1",
        displayName: "Teacher One",
        status: "active",
      })
      .run();

    database.context.db
      .insert(licenses)
      .values({
        id: "license-1",
        teacherId: "teacher-1",
        status: "active",
        startsAt: new Date("2025-01-01T00:00:00.000Z"),
        endsAt: new Date("2026-01-01T00:00:00.000Z"),
        maxDevices: 2,
      })
      .run();

    database.context.db
      .insert(activationCodes)
      .values({
        id: "code-1",
        licenseId: "license-1",
        codeHash: "code-hash-1",
        status: "available",
        expiresAt: new Date("2025-12-01T00:00:00.000Z"),
      })
      .run();

    const firstActivation = {
      id: "activation-1",
      licenseId: "license-1",
      activationCodeId: "code-1",
      teacherId: "teacher-1",
      deviceIdHash: "device-hash-1",
      accessTokenHash: "token-hash-1",
      status: "active" as const,
      activatedAt: new Date("2025-02-01T00:00:00.000Z"),
    };

    database.context.db.insert(activations).values(firstActivation).run();

    expect(() =>
      database!.context.db
        .insert(activations)
        .values({
          ...firstActivation,
          id: "activation-2",
          deviceIdHash: "device-hash-2",
          accessTokenHash: "token-hash-2",
        })
        .run(),
    ).toThrow();

    database.context.db
      .insert(activations)
      .values({
        ...firstActivation,
        id: "activation-3",
        activationCodeId: null,
        deviceIdHash: "device-hash-3",
        accessTokenHash: "token-hash-3",
        status: "released",
      })
      .run();

    database.context.db
      .update(activations)
      .set({ status: "revoked" })
      .where(eq(activations.id, "activation-1"))
      .run();

    const stored = database.context.db.select().from(activations).all();
    expect(stored).toHaveLength(2);
    expect(
      stored.find((record) => record.id === "activation-1")?.status,
    ).toBe("revoked");
    expect(
      stored.find((record) => record.id === "activation-3")?.status,
    ).toBe("released");
  });
});
