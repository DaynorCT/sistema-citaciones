import { randomUUID } from "node:crypto";

import type { DatabaseContext } from "@/db/client";
import type { Activation, License } from "@/db/schema";

import {
  generateActivationToken,
  hashActivationCode,
  hashActivationToken,
  hashInstallationId,
  isActivationCode,
  normalizeActivationCode,
} from "./code";
import { DomainError, LicensingError } from "./errors";
import type { EntitlementSigner } from "./entitlement";
import {
  ActivationCodeRepository,
  ActivationRepository,
  AuditRepository,
  LicenseRepository,
  TeacherRepository,
  type AuditActor,
} from "./repositories";
import { inImmediateTransaction } from "./transaction";

export type ActivationStatus =
  | "ACTIVE"
  | "SUSPENDED"
  | "REVOKED"
  | "EXPIRED"
  | "DEVICE_REVOKED";

export interface RedeemActivationInput {
  code: string;
  installationId: string;
  appVersion: string;
  deviceName: string;
}

export interface RedeemActivationResult {
  activationId: string;
  activationToken: string;
  entitlement: string;
  reused: boolean;
  teacher: { name: string; email: string };
  license: {
    expiresAt: string;
    offlineGraceHours: number;
    version: number;
  };
}

export interface RecoverActivationResult {
  entitlement: string;
  teacher: { name: string; email: string };
  license: {
    expiresAt: string;
    offlineGraceHours: number;
    version: number;
  };
}

export interface ActivationStatusResult {
  status: ActivationStatus;
  licenseStatus: ActivationStatus;
  expiresAt: string;
  offlineGraceHours: number;
  version: number;
  serverTime: string;
}

export class ActivationService {
  readonly #codes: ActivationCodeRepository;
  readonly #activations: ActivationRepository;
  readonly #licenses: LicenseRepository;
  readonly #teachers: TeacherRepository;
  readonly #audits: AuditRepository;
  readonly #hashSecret: string;
  readonly #signer: EntitlementSigner;
  readonly #now: () => Date;

  constructor(
    private readonly context: DatabaseContext,
    options: {
      hashSecret: string;
      signer: EntitlementSigner;
      now?: () => Date;
    },
  ) {
    this.#codes = new ActivationCodeRepository(context.db);
    this.#activations = new ActivationRepository(context.db);
    this.#licenses = new LicenseRepository(context.db);
    this.#teachers = new TeacherRepository(context.db);
    this.#audits = new AuditRepository(context.db);
    this.#hashSecret = options.hashSecret;
    this.#signer = options.signer;
    this.#now = options.now ?? (() => new Date());
  }

  get(id: string): Activation | undefined {
    return this.#activations.findById(id);
  }

  listByLicense(licenseId: string): Activation[] {
    return this.#activations.listByLicense(licenseId);
  }

  redeem(input: RedeemActivationInput): RedeemActivationResult {
    const normalized = validateRedeemInput(input);
    const codeHash = hashActivationCode(normalized.code, this.#hashSecret);
    const deviceIdHash = hashInstallationId(
      normalized.installationId,
      this.#hashSecret,
    );

    return inImmediateTransaction(this.context, () => {
      const code = this.#codes.findByHash(codeHash);
      if (!code) throw new LicensingError("INVALID_CODE");

      const license = this.#licenses.findById(code.licenseId);
      if (!license) throw new LicensingError("LICENSE_NOT_ACTIVE");

      if (code.status === "redeemed") {
        return this.#recover(code.id, {
          license,
          deviceIdHash,
          installationId: normalized.installationId,
          appVersion: normalized.appVersion,
          deviceName: normalized.deviceName,
        });
      }
      if (code.status === "revoked") throw new LicensingError("INVALID_CODE");
      if (
        code.status === "expired" ||
        (code.expiresAt && code.expiresAt.getTime() <= this.#now().getTime())
      ) {
        throw new LicensingError("CODE_EXPIRED");
      }

      assertLicenseCanRedeem(license, this.#now());
      const activacionDelDispositivo = this.#activations.findActiveByDevice(
        license.id,
        deviceIdHash,
      );
      if (activacionDelDispositivo) {
        // The device already holds this license: the code does not create a
        // second activation and does not take another slot. It reissues the
        // entitlement for the device that already has it, and stays available
        // so it can still be used on another device.
        return this.#reissueForLicensedDevice(activacionDelDispositivo, license, {
          installationId: normalized.installationId,
          appVersion: normalized.appVersion,
          deviceName: normalized.deviceName,
        });
      }
      if (
        this.#activations.countActiveByLicense(license.id) >= license.maxDevices
      ) {
        throw new LicensingError("DEVICE_LIMIT_REACHED");
      }

      const teacher = this.#teachers.findById(license.teacherId);
      if (!teacher) throw new LicensingError("LICENSE_NOT_ACTIVE");

      const activationId = randomUUID();
      const activationToken = generateActivationToken();
      const version = license.version + 1;
      const activation = this.#activations.create({
        id: activationId,
        licenseId: license.id,
        activationCodeId: code.id,
        teacherId: teacher.id,
        deviceIdHash,
        accessTokenHash: hashActivationToken(activationToken, this.#hashSecret),
        activatedAt: this.#now(),
        appVersion: normalized.appVersion,
        deviceName: normalized.deviceName,
      });
      this.#codes.update(code.id, {
        status: "redeemed",
        redeemedAt: this.#now(),
      });
      this.#licenses.update(license.id, { version });
      this.#audits.create({
        id: randomUUID(),
        actorType: "activation",
        actorId: activation.id,
        action: "activation.redeemed",
        entityType: "activation",
        entityId: activation.id,
        metadata: {
          activationCodeId: code.id,
          licenseId: license.id,
          version,
        },
      });

      const entitlement = this.#signer.sign({
        licenseId: license.id,
        activationId: activation.id,
        version,
        exp: Math.floor(license.endsAt.getTime() / 1_000),
        offlineGraceHours: license.offlineGraceHours,
        status: "ACTIVE",
        teacherEmail: teacher.email,
        installationId: normalized.installationId,
      });

      return {
        activationId: activation.id,
        activationToken,
        entitlement,
        reused: false,
        teacher: { name: teacher.displayName, email: teacher.email ?? "" },
        license: {
          expiresAt: license.endsAt.toISOString(),
          offlineGraceHours: license.offlineGraceHours,
          version,
        },
      };
    });
  }

  /**
   * Reissues the entitlement of an installation that already holds a license.
   *
   * The recovery never creates an activation, never consumes a code and never
   * rotates the activation token: it only proves that the code belongs to the
   * license this device already holds, so a lost password can be restored
   * without touching a single academic record.
   */
  recover(input: RedeemActivationInput): RecoverActivationResult {
    const normalized = validateRedeemInput(input);
    const codeHash = hashActivationCode(normalized.code, this.#hashSecret);
    const deviceIdHash = hashInstallationId(
      normalized.installationId,
      this.#hashSecret,
    );

    return inImmediateTransaction(this.context, () => {
      const code = this.#codes.findByHash(codeHash);
      if (!code) throw new LicensingError("INVALID_CODE");
      if (code.status === "revoked") throw new LicensingError("INVALID_CODE");
      if (
        code.status === "expired" ||
        (code.expiresAt && code.expiresAt.getTime() <= this.#now().getTime())
      ) {
        throw new LicensingError("CODE_EXPIRED");
      }

      // The activation is the one of the code's license on this device: a
      // device that holds several licenses never recovers the wrong one.
      const activation = this.#activations.findActiveByDevice(
        code.licenseId,
        deviceIdHash,
      );
      if (!activation) {
        throw new LicensingError("ACTIVATION_NOT_FOUND");
      }

      const license = this.#licenses.findById(activation.licenseId);
      if (!license) throw new LicensingError("LICENSE_NOT_ACTIVE");
      assertLicenseCanRedeem(license, this.#now());

      const teacher = this.#teachers.findById(license.teacherId);
      if (!teacher) throw new LicensingError("LICENSE_NOT_ACTIVE");

      const entitlement = this.#signer.sign({
        licenseId: license.id,
        activationId: activation.id,
        version: license.version,
        exp: Math.floor(license.endsAt.getTime() / 1_000),
        offlineGraceHours: license.offlineGraceHours,
        status: "ACTIVE",
        teacherEmail: teacher.email,
        installationId: normalized.installationId,
      });

      this.#audits.create({
        id: randomUUID(),
        actorType: "activation",
        actorId: activation.id,
        action: "activation.entitlement_reissued",
        entityType: "activation",
        entityId: activation.id,
        metadata: {
          licenseId: license.id,
          previousStatus: activation.status,
          previousVersion: license.version,
          version: license.version,
        },
      });

      return {
        entitlement,
        teacher: { name: teacher.displayName, email: teacher.email ?? "" },
        license: {
          expiresAt: license.endsAt.toISOString(),
          offlineGraceHours: license.offlineGraceHours,
          version: license.version,
        },
      };
    });
  }

  getStatus(activationToken: string): ActivationStatusResult {
    const token = activationToken.trim();
    if (!token || token.length > 512) {
      throw new LicensingError("ACTIVATION_NOT_FOUND");
    }

    return inImmediateTransaction(this.context, () => {
      const activation = this.#activations.findByAccessTokenHash(
        hashActivationToken(token, this.#hashSecret),
      );
      if (!activation) throw new LicensingError("ACTIVATION_NOT_FOUND");

      const license = this.#licenses.findById(activation.licenseId);
      if (!license) throw new LicensingError("ACTIVATION_NOT_FOUND");

      const signedVersion = this.#signedEntitlementVersion(activation.id);
      if (signedVersion !== null && license.version < signedVersion) {
        throw new LicensingError("ACTIVATION_NOT_FOUND");
      }

      const now = this.#now();
      this.#activations.update(activation.id, { lastVerifiedAt: now });
      const licenseStatus = resolveLicenseStatus(license, now);
      const status =
        activation.status === "active"
          ? licenseStatus
          : "DEVICE_REVOKED";

      return {
        status,
        licenseStatus,
        expiresAt: license.endsAt.toISOString(),
        offlineGraceHours: license.offlineGraceHours,
        version: license.version,
        serverTime: now.toISOString(),
      };
    });
  }

  revoke(id: string, actor: AuditActor): Activation {
    return this.#transition(id, "revoked", actor);
  }

  release(id: string, actor: AuditActor): Activation {
    return this.#transition(id, "released", actor);
  }

  #recover(
    activationCodeId: string,
    input: {
      license: License;
      deviceIdHash: string;
      installationId: string;
      appVersion: string;
      deviceName: string;
    },
  ): RedeemActivationResult {
    const activation = this.#activations.findByActivationCodeId(
      activationCodeId,
    );
    if (!activation || activation.deviceIdHash !== input.deviceIdHash) {
      throw new LicensingError("CODE_ALREADY_USED");
    }
    if (
      activation.status !== "active" &&
      activation.status !== "revoked" &&
      activation.status !== "released"
    ) {
      throw new LicensingError("CODE_ALREADY_USED");
    }

    assertLicenseCanRedeem(input.license, this.#now());
    const teacher = this.#teachers.findById(input.license.teacherId);
    if (!teacher) throw new LicensingError("LICENSE_NOT_ACTIVE");

    const reactivating = activation.status !== "active";
    if (
      reactivating &&
      this.#activations.countActiveByLicense(input.license.id) >=
        input.license.maxDevices
    ) {
      throw new LicensingError("DEVICE_LIMIT_REACHED");
    }

    const version = reactivating
      ? input.license.version + 1
      : input.license.version;
    const activationToken = generateActivationToken();
    const entitlement = this.#signer.sign({
      licenseId: input.license.id,
      activationId: activation.id,
      version,
      exp: Math.floor(input.license.endsAt.getTime() / 1_000),
      offlineGraceHours: input.license.offlineGraceHours,
      status: "ACTIVE",
      teacherEmail: teacher.email,
      installationId: input.installationId,
    });
    this.#activations.update(activation.id, {
      accessTokenHash: hashActivationToken(activationToken, this.#hashSecret),
      ...(reactivating
        ? {
            status: "active" as const,
            revokedAt: null,
            releasedAt: null,
          }
        : {}),
      appVersion: input.appVersion,
      deviceName: input.deviceName,
      lastVerifiedAt: this.#now(),
    });
    if (reactivating) {
      this.#licenses.update(input.license.id, { version });
    }
    this.#audits.create({
      id: randomUUID(),
      actorType: "activation",
      actorId: activation.id,
      action: reactivating
        ? "activation.reactivated"
        : "activation.entitlement_reissued",
      entityType: "activation",
      entityId: activation.id,
      metadata: {
        licenseId: input.license.id,
        previousStatus: activation.status,
        previousVersion: input.license.version,
        version,
      },
    });

    return {
      activationId: activation.id,
      activationToken,
      entitlement,
      reused: true,
      teacher: { name: teacher.displayName, email: teacher.email ?? "" },
      license: {
        expiresAt: input.license.endsAt.toISOString(),
        offlineGraceHours: input.license.offlineGraceHours,
        version,
      },
    };
  }

  /**
   * Reissues the entitlement of a device that already holds the license.
   *
   * No activation is created, no slot is taken and the license version does
   * not move: the same activation keeps answering for the device, with a
   * fresh activation token.
   */
  #reissueForLicensedDevice(
    activation: Activation,
    license: License,
    input: { installationId: string; appVersion: string; deviceName: string },
  ): RedeemActivationResult {
    const teacher = this.#teachers.findById(license.teacherId);
    if (!teacher) throw new LicensingError("LICENSE_NOT_ACTIVE");

    const activationToken = generateActivationToken();
    const entitlement = this.#signer.sign({
      licenseId: license.id,
      activationId: activation.id,
      version: license.version,
      exp: Math.floor(license.endsAt.getTime() / 1_000),
      offlineGraceHours: license.offlineGraceHours,
      status: "ACTIVE",
      teacherEmail: teacher.email,
      installationId: input.installationId,
    });

    this.#activations.update(activation.id, {
      accessTokenHash: hashActivationToken(activationToken, this.#hashSecret),
      lastVerifiedAt: this.#now(),
    });
    this.#audits.create({
      id: randomUUID(),
      actorType: "activation",
      actorId: activation.id,
      action: "activation.entitlement_reissued",
      entityType: "activation",
      entityId: activation.id,
      metadata: {
        licenseId: license.id,
        previousStatus: activation.status,
        previousVersion: license.version,
        version: license.version,
      },
    });

    return {
      activationId: activation.id,
      activationToken,
      entitlement,
      reused: true,
      teacher: { name: teacher.displayName, email: teacher.email ?? "" },
      license: {
        expiresAt: license.endsAt.toISOString(),
        offlineGraceHours: license.offlineGraceHours,
        version: license.version,
      },
    };
  }

  #signedEntitlementVersion(activationId: string): number | null {
    const event = this.#audits.findLatestForEntityActions(
      "activation",
      activationId,
      [
        "activation.redeemed",
        "activation.entitlement_reissued",
        "activation.reactivated",
      ],
    );
    if (!event) return null;

    try {
      const metadata = JSON.parse(event.metadata) as { version?: unknown };
      return Number.isInteger(metadata.version)
        ? Number(metadata.version)
        : null;
    } catch {
      return null;
    }
  }

  #transition(
    id: string,
    target: "revoked" | "released",
    actor: AuditActor,
  ): Activation {
    return inImmediateTransaction(this.context, () => {
      const current = this.#activations.findById(id);
      if (!current) {
        throw new DomainError("ACTIVATION_NOT_FOUND", "Activation was not found.");
      }
      if (current.status !== "active") {
        throw new DomainError(
          "INVALID_ACTIVATION_TRANSITION",
          "Only an active activation can be revoked or released.",
        );
      }

      const license = this.#licenses.findById(current.licenseId)!;
      const version = license.version + 1;
      const updated = this.#activations.update(id, {
        status: target,
        ...(target === "revoked"
          ? { revokedAt: this.#now() }
          : { releasedAt: this.#now() }),
      })!;
      this.#licenses.update(license.id, { version });
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action: target === "revoked" ? "activation.revoked" : "activation.released",
        entityType: "activation",
        entityId: id,
        metadata: {
          licenseId: license.id,
          previousVersion: license.version,
          version,
        },
      });
      return updated;
    });
  }
}

function validateRedeemInput(input: RedeemActivationInput): {
  code: string;
  installationId: string;
  appVersion: string;
  deviceName: string;
} {
  const code = normalizeActivationCode(input.code ?? "");
  const installationId = input.installationId?.trim() ?? "";
  const appVersion = input.appVersion?.trim() ?? "";
  const deviceName = input.deviceName?.trim() ?? "";

  if (!isActivationCode(code)) throw new LicensingError("INVALID_CODE");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(installationId)) {
    throw new LicensingError("INVALID_CODE");
  }
  if (!appVersion || appVersion.length > 50 || /[\u0000-\u001f]/.test(appVersion)) {
    throw new LicensingError("INVALID_CODE");
  }
  if (!deviceName || deviceName.length > 200 || /[\u0000-\u001f]/.test(deviceName)) {
    throw new LicensingError("INVALID_CODE");
  }

  return { code, installationId, appVersion, deviceName };
}

function assertLicenseCanRedeem(license: License, now: Date): void {
  if (license.status === "suspended" || license.status === "revoked") {
    throw new LicensingError("LICENSE_NOT_ACTIVE");
  }
  if (license.status === "expired" || now.getTime() >= license.endsAt.getTime()) {
    throw new LicensingError("LICENSE_EXPIRED");
  }
  if (now.getTime() < license.startsAt.getTime()) {
    throw new LicensingError("LICENSE_NOT_ACTIVE");
  }
}

function resolveLicenseStatus(license: License, now: Date): ActivationStatus {
  if (license.status === "revoked") return "REVOKED";
  if (license.status === "suspended") return "SUSPENDED";
  if (license.status === "expired" || now.getTime() >= license.endsAt.getTime()) {
    return "EXPIRED";
  }
  if (now.getTime() < license.startsAt.getTime()) return "SUSPENDED";
  return "ACTIVE";
}
