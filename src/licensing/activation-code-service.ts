import { randomUUID } from "node:crypto";

import type { DatabaseContext } from "@/db/client";
import type { ActivationCode } from "@/db/schema";

import {
  generateActivationCode,
  hashActivationCode,
} from "./code";
import { DomainError } from "./errors";
import {
  ActivationCodeRepository,
  AuditRepository,
  type AuditActor,
} from "./repositories";
import { inImmediateTransaction } from "./transaction";

const DEFAULT_CODE_VALIDITY_DAYS = 30;

export interface CreateActivationCodeInput {
  licenseId: string;
  expiresAt?: Date;
}

export interface CreatedActivationCode {
  id: string;
  code: string;
  expiresAt: Date;
}

export class ActivationCodeService {
  readonly #codes: ActivationCodeRepository;
  readonly #audits: AuditRepository;
  readonly #hashSecret: string;
  readonly #now: () => Date;

  constructor(
    private readonly context: DatabaseContext,
    options: { hashSecret: string; now?: () => Date },
  ) {
    this.#codes = new ActivationCodeRepository(context.db);
    this.#audits = new AuditRepository(context.db);
    this.#hashSecret = options.hashSecret;
    this.#now = options.now ?? (() => new Date());
  }

  get(id: string): ActivationCode | undefined {
    return this.#codes.findById(id);
  }

  listByLicense(licenseId: string): ActivationCode[] {
    return this.#codes.listByLicense(licenseId);
  }

  create(
    input: CreateActivationCodeInput,
    actor: AuditActor,
  ): CreatedActivationCode {
    const now = this.#now();
    const expiresAt =
      input.expiresAt ??
      new Date(now.getTime() + DEFAULT_CODE_VALIDITY_DAYS * 86_400_000);
    if (
      Number.isNaN(expiresAt.getTime()) ||
      expiresAt.getTime() <= now.getTime()
    ) {
      throw new DomainError(
        "INVALID_CODE_EXPIRY",
        "Activation code expiry must be in the future.",
      );
    }

    const code = generateActivationCode();
    const codeHash = hashActivationCode(code, this.#hashSecret);

    return inImmediateTransaction(this.context, () => {
      const record = this.#codes.create({
        id: randomUUID(),
        licenseId: input.licenseId,
        codeHash,
        expiresAt,
      });
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action: "activation_code.created",
        entityType: "activation_code",
        entityId: record.id,
        metadata: { licenseId: input.licenseId, expiresAt: expiresAt.toISOString() },
      });
      return { id: record.id, code, expiresAt };
    });
  }

  revoke(id: string, actor: AuditActor): ActivationCode {
    const current = this.#codes.findById(id);
    if (!current) {
      throw new DomainError(
        "ACTIVATION_CODE_NOT_FOUND",
        "Activation code was not found.",
      );
    }
    if (current.status !== "available") {
      throw new DomainError(
        "INVALID_CODE_TRANSITION",
        "Only an available activation code can be revoked.",
      );
    }

    return inImmediateTransaction(this.context, () => {
      const record = this.#codes.update(id, { status: "revoked" })!;
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action: "activation_code.revoked",
        entityType: "activation_code",
        entityId: id,
        metadata: { licenseId: record.licenseId },
      });
      return record;
    });
  }
}
