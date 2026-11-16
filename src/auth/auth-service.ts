import { randomUUID, timingSafeEqual } from "node:crypto";

import type { DatabaseContext } from "@/db/client";
import type { Administrator } from "@/db/schema";
import { AuditRepository } from "@/licensing/repositories";
import { inImmediateTransaction } from "@/licensing/transaction";

import { adminError } from "@/http/errors";

import { AdministratorRepository } from "./administrator-repository";
import { verifyPassword } from "./password";
import { AdminSessionService } from "./session-service";

/**
 * Argon2id hash of a random throwaway value. It is used to equalize the
 * response time of a login attempt for an unknown email with the response
 * time of a login attempt for a known email. It is not a credential.
 */
const TIMING_EQUALIZATION_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$f/MSuPOFKNuefjsVKjFrNQ$PBd7IEn65URJC0zqnuuwQ6XO3ZScSzQrACkyC3Wikmk";

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  administrator: Administrator;
  sessionId: string;
  token: string;
  expiresAt: Date;
}

/**
 * Administrator authentication.
 *
 * Every failure returns the same generic error so that the response never
 * reveals whether an email exists, and neither the password nor the session
 * token is ever persisted or logged.
 */
export class AdminAuthService {
  readonly #context: DatabaseContext;
  readonly #administrators: AdministratorRepository;
  readonly #sessions: AdminSessionService;
  readonly #audits: AuditRepository;

  constructor(
    context: DatabaseContext,
    options: { sessionSecret: string; now?: () => Date },
  ) {
    this.#context = context;
    this.#administrators = new AdministratorRepository(context.db);
    this.#sessions = new AdminSessionService(context, {
      sessionSecret: options.sessionSecret,
      ...(options.now ? { now: options.now } : {}),
    });
    this.#audits = new AuditRepository(context.db);
  }

  async login(input: LoginInput): Promise<LoginResult> {
    const email = input.email.trim().toLowerCase();
    const administrator = this.#administrators.findByEmail(email);

    if (!administrator) {
      await this.#equalizeTiming(input.password);
      this.#auditLoginFailure(null, email, "unknown_administrator");
      throw adminError("INVALID_CREDENTIALS");
    }

    const valid = await this.#verify(administrator.passwordHash, input.password);
    if (!valid) {
      this.#auditLoginFailure(administrator.id, email, "invalid_password");
      throw adminError("INVALID_CREDENTIALS");
    }

    if (administrator.status !== "active") {
      this.#auditLoginFailure(administrator.id, email, "administrator_suspended");
      throw adminError("INVALID_CREDENTIALS");
    }

    // The rotation of the credential, the creation of the new session and the
    // audit event are one transaction: a failure never leaves a session
    // without its audit trail.
    const issued = inImmediateTransaction(this.#context, () => {
      // The credential is re-read under the write lock, right before the
      // rotation. A password reset that committed while the verification was
      // running must invalidate this login instead of opening a session with
      // the old password.
      const current = this.#administrators.findById(administrator.id);
      if (
        !current ||
        current.status !== "active" ||
        !sameHash(current.passwordHash, administrator.passwordHash)
      ) {
        return null;
      }

      // Every login rotates the credential: the previous sessions of the
      // administrator are replaced by the new one.
      this.#sessions.revokeAllForAdministrator(administrator.id);
      const session = this.#sessions.issue(administrator.id);
      this.#audits.create({
        id: randomUUID(),
        actorType: "admin",
        actorId: administrator.id,
        action: "admin.login.succeeded",
        entityType: "administrator",
        entityId: administrator.id,
        metadata: { role: administrator.role },
      });
      return session;
    });

    if (!issued) {
      // The credential changed while the password was being verified: the
      // answer is the same generic error and no session is created.
      this.#auditLoginFailure(administrator.id, email, "credential_changed");
      throw adminError("INVALID_CREDENTIALS");
    }

    return {
      administrator,
      sessionId: issued.session.id,
      token: issued.token,
      expiresAt: issued.session.expiresAt,
    };
  }

  /** Revokes the session of an administrator that signs out. */
  logout(administratorId: string, sessionId: string): void {
    // The revocation and its audit event are one transaction: a session is
    // never revoked without the record of the sign out.
    inImmediateTransaction(this.#context, () => {
      this.#sessions.revoke(sessionId);
      this.#audits.create({
        id: randomUUID(),
        actorType: "admin",
        actorId: administratorId,
        action: "admin.logout",
        entityType: "administrator",
        entityId: administratorId,
        metadata: { sessionId },
      });
    });
  }

  async #verify(hash: string, password: string): Promise<boolean> {
    try {
      return await verifyPassword(hash, password);
    } catch {
      return false;
    }
  }

  async #equalizeTiming(password: string): Promise<void> {
    try {
      await verifyPassword(TIMING_EQUALIZATION_HASH, password);
    } catch {
      // The placeholder hash cannot fail; the guard only keeps the timing
      // equalization path free of unexpected exceptions.
    }
  }

  #auditLoginFailure(
    administratorId: string | null,
    email: string,
    reason: string,
  ): void {
    this.#audits.create({
      id: randomUUID(),
      actorType: "admin",
      actorId: administratorId,
      action: "admin.login.failed",
      entityType: "administrator",
      entityId: administratorId ?? "unknown",
      metadata: { email, reason },
    });
  }
}

/** Compares two credential hashes without leaking their content. */
function sameHash(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left, "utf8");
  const rightBytes = Buffer.from(right, "utf8");
  if (leftBytes.length !== rightBytes.length) return false;
  return timingSafeEqual(leftBytes, rightBytes);
}
