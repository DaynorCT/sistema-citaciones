import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const createdAt = (name: string) =>
  integer(name, { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

const optionalTimestamp = (name: string) =>
  integer(name, { mode: "timestamp_ms" });

export const administrators = sqliteTable(
  "administrators",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull().default("super_admin"),
    status: text("status").notNull().default("active"),
    createdAt: createdAt("created_at"),
    updatedAt: createdAt("updated_at"),
  },
  (table) => [
    uniqueIndex("administrators_email_unique").on(table.email),
    index("administrators_status_idx").on(table.status),
    check(
      "administrators_role_check",
      sql`${table.role} in ('super_admin', 'admin', 'auditor')`,
    ),
    check(
      "administrators_status_check",
      sql`${table.status} in ('active', 'suspended')`,
    ),
    check(
      "administrators_email_check",
      sql`length(trim(${table.email})) > 3`,
    ),
    check("administrators_name_check", sql`length(trim(${table.name})) > 0`),
  ],
);

export const adminSessions = sqliteTable(
  "admin_sessions",
  {
    id: text("id").primaryKey(),
    administratorId: text("administrator_id")
      .notNull()
      .references(() => administrators.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    tokenHash: text("token_hash").notNull(),
    status: text("status").notNull().default("active"),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    revokedAt: optionalTimestamp("revoked_at"),
    createdAt: createdAt("created_at"),
    updatedAt: createdAt("updated_at"),
  },
  (table) => [
    uniqueIndex("admin_sessions_token_hash_unique").on(table.tokenHash),
    index("admin_sessions_administrator_idx").on(table.administratorId),
    index("admin_sessions_expires_at_idx").on(table.expiresAt),
    check(
      "admin_sessions_status_check",
      sql`${table.status} in ('active', 'revoked', 'expired')`,
    ),
  ],
);

export const teachers = sqliteTable(
  "teachers",
  {
    id: text("id").primaryKey(),
    externalId: text("external_id").notNull(),
    email: text("email"),
    displayName: text("display_name").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: createdAt("created_at"),
    updatedAt: createdAt("updated_at"),
  },
  (table) => [
    uniqueIndex("teachers_external_id_unique").on(table.externalId),
    uniqueIndex("teachers_email_unique").on(table.email),
    index("teachers_status_idx").on(table.status),
    check(
      "teachers_status_check",
      sql`${table.status} in ('active', 'suspended')`,
    ),
    check(
      "teachers_external_id_check",
      sql`length(trim(${table.externalId})) > 0`,
    ),
    check(
      "teachers_display_name_check",
      sql`length(trim(${table.displayName})) > 0`,
    ),
  ],
);

export const licenses = sqliteTable(
  "licenses",
  {
    id: text("id").primaryKey(),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => teachers.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    status: text("status").notNull().default("active"),
    version: integer("version").notNull().default(1),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
    maxDevices: integer("max_devices").notNull().default(1),
    offlineGraceHours: integer("offline_grace_hours").notNull().default(72),
    revokedAt: optionalTimestamp("revoked_at"),
    createdAt: createdAt("created_at"),
    updatedAt: createdAt("updated_at"),
  },
  (table) => [
    index("licenses_teacher_idx").on(table.teacherId),
    index("licenses_status_idx").on(table.status),
    index("licenses_validity_idx").on(table.startsAt, table.endsAt),
    check(
      "licenses_status_check",
      sql`${table.status} in ('active', 'suspended', 'revoked', 'expired')`,
    ),
    check(
      "licenses_validity_check",
      sql`${table.endsAt} > ${table.startsAt}`,
    ),
    check(
      "licenses_max_devices_check",
      sql`${table.maxDevices} between 1 and 1000`,
    ),
    check("licenses_version_check", sql`${table.version} >= 1`),
    check(
      "licenses_offline_grace_hours_check",
      sql`${table.offlineGraceHours} between 0 and 8760`,
    ),
  ],
);

export const activationCodes = sqliteTable(
  "activation_codes",
  {
    id: text("id").primaryKey(),
    licenseId: text("license_id")
      .notNull()
      .references(() => licenses.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    codeHash: text("code_hash").notNull(),
    status: text("status").notNull().default("available"),
    expiresAt: optionalTimestamp("expires_at"),
    redeemedAt: optionalTimestamp("redeemed_at"),
    createdAt: createdAt("created_at"),
    updatedAt: createdAt("updated_at"),
  },
  (table) => [
    uniqueIndex("activation_codes_code_hash_unique").on(table.codeHash),
    index("activation_codes_license_idx").on(table.licenseId),
    index("activation_codes_status_idx").on(table.status),
    index("activation_codes_expires_at_idx").on(table.expiresAt),
    check(
      "activation_codes_status_check",
      sql`${table.status} in ('available', 'redeemed', 'revoked', 'expired')`,
    ),
  ],
);

export const activations = sqliteTable(
  "activations",
  {
    id: text("id").primaryKey(),
    licenseId: text("license_id")
      .notNull()
      .references(() => licenses.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    activationCodeId: text("activation_code_id").references(
      () => activationCodes.id,
      {
        onDelete: "set null",
        onUpdate: "cascade",
      },
    ),
    teacherId: text("teacher_id")
      .notNull()
      .references(() => teachers.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    deviceIdHash: text("device_id_hash").notNull(),
    accessTokenHash: text("access_token_hash").notNull(),
    status: text("status").notNull().default("active"),
    activatedAt: createdAt("activated_at"),
    lastVerifiedAt: optionalTimestamp("last_verified_at"),
    appVersion: text("app_version"),
    deviceName: text("device_name"),
    revokedAt: optionalTimestamp("revoked_at"),
    releasedAt: optionalTimestamp("released_at"),
    createdAt: createdAt("created_at"),
    updatedAt: createdAt("updated_at"),
  },
  (table) => [
    uniqueIndex("activations_access_token_hash_unique").on(
      table.accessTokenHash,
    ),
    uniqueIndex("activations_active_license_device_unique")
      .on(table.licenseId, table.deviceIdHash)
      .where(sql`${table.status} = 'active'`),
    uniqueIndex("activations_activation_code_unique").on(
      table.activationCodeId,
    ),
    index("activations_license_idx").on(table.licenseId),
    index("activations_teacher_idx").on(table.teacherId),
    index("activations_status_idx").on(table.status),
    check(
      "activations_status_check",
      sql`${table.status} in ('active', 'revoked', 'released', 'expired')`,
    ),
  ],
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    metadata: text("metadata").notNull().default("{}"),
    createdAt: createdAt("created_at"),
  },
  (table) => [
    index("audit_logs_actor_idx").on(table.actorType, table.actorId),
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
    index("audit_logs_created_at_idx").on(table.createdAt),
    check(
      "audit_logs_actor_type_check",
      sql`${table.actorType} in ('admin', 'system', 'teacher', 'activation')`,
    ),
    check("audit_logs_action_check", sql`length(trim(${table.action})) > 0`),
    check(
      "audit_logs_entity_type_check",
      sql`length(trim(${table.entityType})) > 0`,
    ),
    check(
      "audit_logs_entity_id_check",
      sql`length(trim(${table.entityId})) > 0`,
    ),
    check(
      "audit_logs_metadata_json_check",
      sql`json_valid(${table.metadata})`,
    ),
  ],
);

export const schema = {
  administrators,
  adminSessions,
  teachers,
  licenses,
  activationCodes,
  activations,
  auditLogs,
};

export type Administrator = typeof administrators.$inferSelect;
export type AdminSession = typeof adminSessions.$inferSelect;
export type Teacher = typeof teachers.$inferSelect;
export type License = typeof licenses.$inferSelect;
export type ActivationCode = typeof activationCodes.$inferSelect;
export type Activation = typeof activations.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
