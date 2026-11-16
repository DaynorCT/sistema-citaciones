import { randomUUID } from "node:crypto";

import type { DatabaseContext } from "@/db/client";
import type { License } from "@/db/schema";

import { DomainError } from "./errors";
import {
  AuditRepository,
  LicenseRepository,
  type AuditActor,
} from "./repositories";
import { inImmediateTransaction } from "./transaction";

export interface CreateLicenseInput {
  teacherId: string;
  startsAt: Date;
  endsAt: Date;
  maxDevices?: number;
  offlineGraceHours?: number;
}

export class LicenseService {
  readonly #licenses: LicenseRepository;
  readonly #audits: AuditRepository;
  readonly #now: () => Date;

  constructor(
    private readonly context: DatabaseContext,
    options: { now?: () => Date } = {},
  ) {
    this.#licenses = new LicenseRepository(context.db);
    this.#audits = new AuditRepository(context.db);
    this.#now = options.now ?? (() => new Date());
  }

  get(id: string): License | undefined {
    return this.#licenses.findById(id);
  }

  list(
    options: {
      teacherId?: string;
      status?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): License[] {
    return this.#licenses.list(options);
  }

  create(input: CreateLicenseInput, actor: AuditActor): License {
    const maxDevices = input.maxDevices ?? 1;
    const offlineGraceHours = input.offlineGraceHours ?? 72;
    validateLicense(input.startsAt, input.endsAt, maxDevices, offlineGraceHours);

    return inImmediateTransaction(this.context, () => {
      const license = this.#licenses.create({
        id: randomUUID(),
        teacherId: input.teacherId,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        maxDevices,
        offlineGraceHours,
      });
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action: "license.created",
        entityType: "license",
        entityId: license.id,
        metadata: { version: license.version },
      });
      return license;
    });
  }

  suspend(id: string, actor: AuditActor): License {
    return this.#transition(id, "suspended", actor);
  }

  reactivate(id: string, actor: AuditActor): License {
    return this.#transition(id, "active", actor);
  }

  revoke(id: string, actor: AuditActor): License {
    return this.#transition(id, "revoked", actor);
  }

  updatePolicy(
    id: string,
    policy: { maxDevices?: number; offlineGraceHours?: number },
    actor: AuditActor,
  ): License {
    return inImmediateTransaction(this.context, () => {
      const current = this.#licenses.findById(id);
      if (!current) {
        throw new DomainError("LICENSE_NOT_FOUND", "License was not found.");
      }
      if (current.status === "revoked") {
        throw new DomainError(
          "LICENSE_REVOKED",
          "A revoked license policy cannot be changed.",
        );
      }

      const maxDevices = policy.maxDevices ?? current.maxDevices;
      const offlineGraceHours =
        policy.offlineGraceHours ?? current.offlineGraceHours;
      validateLicense(
        current.startsAt,
        current.endsAt,
        maxDevices,
        offlineGraceHours,
      );
      if (
        maxDevices === current.maxDevices &&
        offlineGraceHours === current.offlineGraceHours
      ) {
        throw new DomainError(
          "INVALID_LICENSE_POLICY",
          "The license policy did not change.",
        );
      }

      const version = current.version + 1;
      const updated = this.#licenses.update(id, {
        maxDevices,
        offlineGraceHours,
        version,
      })!;
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action: "license.policy_updated",
        entityType: "license",
        entityId: id,
        metadata: {
          previousVersion: current.version,
          version,
          previousMaxDevices: current.maxDevices,
          maxDevices,
          previousOfflineGraceHours: current.offlineGraceHours,
          offlineGraceHours,
        },
      });
      return updated;
    });
  }

  extend(id: string, endsAt: Date, actor: AuditActor): License {
    return inImmediateTransaction(this.context, () => {
      const current = this.#licenses.findById(id);
      if (!current) {
        throw new DomainError("LICENSE_NOT_FOUND", "License was not found.");
      }
      if (current.status === "revoked") {
        throw new DomainError(
          "LICENSE_REVOKED",
          "A revoked license cannot be extended.",
        );
      }
      if (endsAt.getTime() <= current.endsAt.getTime()) {
        throw new DomainError(
          "INVALID_LICENSE_EXTENSION",
          "The new license end must be later than the current end.",
        );
      }

      const version = current.version + 1;
      const updated = this.#licenses.update(id, {
        endsAt,
        version,
        ...(current.status === "expired" ? { status: "active" as const } : {}),
      })!;
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action: "license.extended",
        entityType: "license",
        entityId: id,
        metadata: {
          previousVersion: current.version,
          version,
          previousEndsAt: current.endsAt.toISOString(),
          endsAt: endsAt.toISOString(),
        },
      });
      return updated;
    });
  }

  #transition(
    id: string,
    target: "active" | "suspended" | "revoked",
    actor: AuditActor,
  ): License {
    return inImmediateTransaction(this.context, () => {
      const current = this.#licenses.findById(id);
      if (!current) {
        throw new DomainError("LICENSE_NOT_FOUND", "License was not found.");
      }
      if (target === "active" && current.status !== "suspended") {
        throw new DomainError(
          "INVALID_LICENSE_TRANSITION",
          "Only a suspended license can be reactivated.",
        );
      }
      if (target === "suspended" && current.status !== "active") {
        throw new DomainError(
          "INVALID_LICENSE_TRANSITION",
          "Only an active license can be suspended.",
      );
      }
      if (target === "revoked" && current.status === "revoked") {
        throw new DomainError(
          "INVALID_LICENSE_TRANSITION",
          "The license is already revoked.",
        );
      }

      const version = current.version + 1;
      const updated = this.#licenses.update(id, {
        status: target,
        version,
        ...(target === "revoked" ? { revokedAt: this.#now() } : {}),
      })!;
      const action =
        target === "active"
          ? "license.reactivated"
          : target === "suspended"
            ? "license.suspended"
            : "license.revoked";
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action,
        entityType: "license",
        entityId: id,
        metadata: {
          previousStatus: current.status,
          status: target,
          previousVersion: current.version,
          version,
        },
      });
      return updated;
    });
  }
}

function validateLicense(
  startsAt: Date,
  endsAt: Date,
  maxDevices: number,
  offlineGraceHours: number,
): void {
  if (
    Number.isNaN(startsAt.getTime()) ||
    Number.isNaN(endsAt.getTime()) ||
    endsAt.getTime() <= startsAt.getTime()
  ) {
    throw new DomainError(
      "INVALID_LICENSE",
      "License validity must be a valid increasing date range.",
    );
  }
  if (!Number.isInteger(maxDevices) || maxDevices < 1 || maxDevices > 1_000) {
    throw new DomainError(
      "INVALID_LICENSE",
      "License maxDevices must be between 1 and 1000.",
    );
  }
  if (
    !Number.isInteger(offlineGraceHours) ||
    offlineGraceHours < 0 ||
    offlineGraceHours > 8_760
  ) {
    throw new DomainError(
      "INVALID_LICENSE",
      "License offlineGraceHours must be between 0 and 8760.",
    );
  }
}
