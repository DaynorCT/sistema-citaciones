import type {
  Activation,
  ActivationCode,
  Administrator,
  AdminSession,
  AuditLog,
  License,
  Teacher,
} from "@/db/schema";

/**
 * Response mappers for the admin API.
 *
 * Only these mappers reach the client. Password hashes, session token hashes,
 * activation code hashes, device identifier hashes and access token hashes
 * have no representation here, so they cannot leak by accident.
 */

function toIso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function serializeAdministrator(
  administrator: Administrator,
): Record<string, unknown> {
  return {
    id: administrator.id,
    email: administrator.email,
    name: administrator.name,
    role: administrator.role,
    status: administrator.status,
    createdAt: toIso(administrator.createdAt),
    updatedAt: toIso(administrator.updatedAt),
  };
}

export function serializeSession(
  session: AdminSession,
): Record<string, unknown> {
  return {
    id: session.id,
    status: session.status,
    expiresAt: toIso(session.expiresAt),
    createdAt: toIso(session.createdAt),
  };
}

export function serializeTeacher(teacher: Teacher): Record<string, unknown> {
  return {
    id: teacher.id,
    externalId: teacher.externalId,
    email: teacher.email,
    displayName: teacher.displayName,
    status: teacher.status,
    createdAt: toIso(teacher.createdAt),
    updatedAt: toIso(teacher.updatedAt),
  };
}

export function serializeLicense(license: License): Record<string, unknown> {
  return {
    id: license.id,
    teacherId: license.teacherId,
    status: license.status,
    version: license.version,
    startsAt: toIso(license.startsAt),
    endsAt: toIso(license.endsAt),
    maxDevices: license.maxDevices,
    offlineGraceHours: license.offlineGraceHours,
    revokedAt: toIso(license.revokedAt),
    createdAt: toIso(license.createdAt),
    updatedAt: toIso(license.updatedAt),
  };
}

export function serializeActivationCode(
  code: ActivationCode,
): Record<string, unknown> {
  return {
    id: code.id,
    licenseId: code.licenseId,
    status: code.status,
    expiresAt: toIso(code.expiresAt),
    redeemedAt: toIso(code.redeemedAt),
    createdAt: toIso(code.createdAt),
    updatedAt: toIso(code.updatedAt),
  };
}

export function serializeActivation(
  activation: Activation,
): Record<string, unknown> {
  return {
    id: activation.id,
    licenseId: activation.licenseId,
    activationCodeId: activation.activationCodeId,
    teacherId: activation.teacherId,
    status: activation.status,
    activatedAt: toIso(activation.activatedAt),
    lastVerifiedAt: toIso(activation.lastVerifiedAt),
    appVersion: activation.appVersion,
    deviceName: activation.deviceName,
    revokedAt: toIso(activation.revokedAt),
    releasedAt: toIso(activation.releasedAt),
    createdAt: toIso(activation.createdAt),
    updatedAt: toIso(activation.updatedAt),
  };
}

export function serializeAuditLog(log: AuditLog): Record<string, unknown> {
  return {
    id: log.id,
    actorType: log.actorType,
    actorId: log.actorId,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    metadata: parseMetadata(log.metadata),
    createdAt: toIso(log.createdAt),
  };
}

function parseMetadata(metadata: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(metadata);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Audit metadata is always written as JSON; a malformed value is ignored.
  }
  return {};
}
