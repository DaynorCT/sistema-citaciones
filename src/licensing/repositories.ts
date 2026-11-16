import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

import type { AppDatabase } from "@/db/client";
import {
  activationCodes,
  activations,
  auditLogs,
  licenses,
  teachers,
  type Activation,
  type ActivationCode,
  type AuditLog,
  type License,
  type Teacher,
} from "@/db/schema";

export type AuditActor = {
  type: "admin" | "system" | "teacher" | "activation";
  id?: string | null;
};

export class TeacherRepository {
  constructor(private readonly db: AppDatabase) {}

  findById(id: string): Teacher | undefined {
    return this.db.select().from(teachers).where(eq(teachers.id, id)).get();
  }

  findByExternalId(externalId: string): Teacher | undefined {
    return this.db
      .select()
      .from(teachers)
      .where(eq(teachers.externalId, externalId))
      .get();
  }

  list(options: { status?: string; limit?: number; offset?: number } = {}): Teacher[] {
    const query = this.db.select().from(teachers);
    if (options.status) {
      query.where(eq(teachers.status, options.status));
    }
    query.orderBy(asc(teachers.createdAt), asc(teachers.id));
    if (options.offset !== undefined) query.offset(options.offset);
    query.limit(options.limit ?? 100);
    return query.all();
  }

  create(input: {
    id: string;
    externalId: string;
    email: string | null;
    displayName: string;
    status?: "active" | "suspended";
  }): Teacher {
    this.db.insert(teachers).values(input).run();
    return this.findById(input.id)!;
  }

  update(
    id: string,
    patch: Partial<{
      email: string | null;
      displayName: string;
      status: "active" | "suspended";
    }>,
  ): Teacher | undefined {
    this.db
      .update(teachers)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(teachers.id, id))
      .run();
    return this.findById(id);
  }
}

export class LicenseRepository {
  constructor(private readonly db: AppDatabase) {}

  findById(id: string): License | undefined {
    return this.db.select().from(licenses).where(eq(licenses.id, id)).get();
  }

  list(
    options: {
      teacherId?: string;
      status?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): License[] {
    const filters = [];
    if (options.teacherId) filters.push(eq(licenses.teacherId, options.teacherId));
    if (options.status) filters.push(eq(licenses.status, options.status));
    const query = this.db.select().from(licenses);
    if (filters.length > 0) query.where(and(...filters));
    query.orderBy(desc(licenses.createdAt), asc(licenses.id));
    if (options.offset !== undefined) query.offset(options.offset);
    query.limit(options.limit ?? 100);
    return query.all();
  }

  create(input: {
    id: string;
    teacherId: string;
    status?: "active" | "suspended" | "revoked" | "expired";
    version?: number;
    startsAt: Date;
    endsAt: Date;
    maxDevices?: number;
    offlineGraceHours?: number;
  }): License {
    this.db.insert(licenses).values(input).run();
    return this.findById(input.id)!;
  }

  update(
    id: string,
    patch: Partial<{
      status: "active" | "suspended" | "revoked" | "expired";
      version: number;
      startsAt: Date;
      endsAt: Date;
      maxDevices: number;
      offlineGraceHours: number;
      revokedAt: Date | null;
    }>,
  ): License | undefined {
    this.db
      .update(licenses)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(licenses.id, id))
      .run();
    return this.findById(id);
  }
}

export class ActivationCodeRepository {
  constructor(private readonly db: AppDatabase) {}

  findById(id: string): ActivationCode | undefined {
    return this.db
      .select()
      .from(activationCodes)
      .where(eq(activationCodes.id, id))
      .get();
  }

  findByHash(codeHash: string): ActivationCode | undefined {
    return this.db
      .select()
      .from(activationCodes)
      .where(eq(activationCodes.codeHash, codeHash))
      .get();
  }

  listByLicense(licenseId: string): ActivationCode[] {
    return this.db
      .select()
      .from(activationCodes)
      .where(eq(activationCodes.licenseId, licenseId))
      .orderBy(desc(activationCodes.createdAt), asc(activationCodes.id))
      .all();
  }

  create(input: {
    id: string;
    licenseId: string;
    codeHash: string;
    status?: "available" | "redeemed" | "revoked" | "expired";
    expiresAt: Date | null;
  }): ActivationCode {
    this.db.insert(activationCodes).values(input).run();
    return this.findById(input.id)!;
  }

  update(
    id: string,
    patch: Partial<{
      status: "available" | "redeemed" | "revoked" | "expired";
      redeemedAt: Date | null;
      expiresAt: Date | null;
    }>,
  ): ActivationCode | undefined {
    this.db
      .update(activationCodes)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(activationCodes.id, id))
      .run();
    return this.findById(id);
  }
}

export class ActivationRepository {
  constructor(private readonly db: AppDatabase) {}

  findById(id: string): Activation | undefined {
    return this.db.select().from(activations).where(eq(activations.id, id)).get();
  }

  findByAccessTokenHash(accessTokenHash: string): Activation | undefined {
    return this.db
      .select()
      .from(activations)
      .where(eq(activations.accessTokenHash, accessTokenHash))
      .get();
  }

  findByActivationCodeId(activationCodeId: string): Activation | undefined {
    return this.db
      .select()
      .from(activations)
      .where(eq(activations.activationCodeId, activationCodeId))
      .get();
  }

  findActiveByDevice(
    licenseId: string,
    deviceIdHash: string,
  ): Activation | undefined {
    return this.db
      .select()
      .from(activations)
      .where(
        and(
          eq(activations.licenseId, licenseId),
          eq(activations.deviceIdHash, deviceIdHash),
          eq(activations.status, "active"),
        ),
      )
      .get();
  }

  countActiveByLicense(licenseId: string): number {
    const result = this.db
      .select({ count: sql<number>`count(*)` })
      .from(activations)
      .where(
        and(
          eq(activations.licenseId, licenseId),
          eq(activations.status, "active"),
        ),
      )
      .get();
    return Number(result?.count ?? 0);
  }

  listByLicense(licenseId: string): Activation[] {
    return this.db
      .select()
      .from(activations)
      .where(eq(activations.licenseId, licenseId))
      .orderBy(desc(activations.activatedAt), asc(activations.id))
      .all();
  }

  create(input: {
    id: string;
    licenseId: string;
    activationCodeId: string | null;
    teacherId: string;
    deviceIdHash: string;
    accessTokenHash: string;
    status?: "active" | "revoked" | "released" | "expired";
    activatedAt: Date;
    appVersion?: string | null;
    deviceName?: string | null;
  }): Activation {
    this.db.insert(activations).values(input).run();
    return this.findById(input.id)!;
  }

  update(
    id: string,
    patch: Partial<{
      accessTokenHash: string;
      status: "active" | "revoked" | "released" | "expired";
      lastVerifiedAt: Date | null;
      appVersion: string | null;
      deviceName: string | null;
      revokedAt: Date | null;
      releasedAt: Date | null;
    }>,
  ): Activation | undefined {
    this.db
      .update(activations)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(activations.id, id))
      .run();
    return this.findById(id);
  }
}

export class AuditRepository {
  constructor(private readonly db: AppDatabase) {}

  create(input: {
    id: string;
    actorType: AuditActor["type"];
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
  }): AuditLog {
    this.db
      .insert(auditLogs)
      .values({
        id: input.id,
        actorType: input.actorType,
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadata: JSON.stringify(input.metadata ?? {}),
      })
      .run();
    return this.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.id, input.id))
      .get()!;
  }

  findLatestForEntity(
    entityType: string,
    entityId: string,
    action: string,
  ): AuditLog | undefined {
    return this.db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.entityType, entityType),
          eq(auditLogs.entityId, entityId),
          eq(auditLogs.action, action),
        ),
      )
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .get();
  }

  findLatestForEntityActions(
    entityType: string,
    entityId: string,
    actions: string[],
  ): AuditLog | undefined {
    if (actions.length === 0) return undefined;
    return this.db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.entityType, entityType),
          eq(auditLogs.entityId, entityId),
          inArray(auditLogs.action, actions),
        ),
      )
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .get();
  }

  list(
    options: {
      actorType?: string;
      action?: string;
      entityType?: string;
      entityId?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): AuditLog[] {
    const filters = [];
    if (options.actorType) filters.push(eq(auditLogs.actorType, options.actorType));
    if (options.action) filters.push(eq(auditLogs.action, options.action));
    if (options.entityType) {
      filters.push(eq(auditLogs.entityType, options.entityType));
    }
    if (options.entityId) filters.push(eq(auditLogs.entityId, options.entityId));
    const query = this.db.select().from(auditLogs);
    if (filters.length > 0) query.where(and(...filters));
    query.orderBy(desc(auditLogs.createdAt), asc(auditLogs.id));
    if (options.offset !== undefined) query.offset(options.offset);
    query.limit(options.limit ?? 100);
    return query.all();
  }
}
