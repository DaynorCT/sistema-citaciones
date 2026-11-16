import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import type { DatabaseContext } from "@/db/client";
import {
  adminSessions,
  type Administrator,
  type AdminSession,
} from "@/db/schema";

import { AdministratorRepository } from "./administrator-repository";
import {
  ADMIN_SESSION_TTL_MS,
  generateSessionToken,
  hashSessionToken,
} from "./session";

export type SessionRejectionReason =
  | "not_found"
  | "expired"
  | "revoked"
  | "administrator_inactive";

export type SessionResolution =
  | {
      ok: true;
      session: AdminSession;
      administrator: Administrator;
    }
  | { ok: false; reason: SessionRejectionReason };

export interface IssuedSession {
  session: AdminSession;
  token: string;
}

/**
 * Server-side administrator sessions.
 *
 * The plaintext token exists only in the login response cookie. The database
 * stores a keyed hash, so sessions can be revoked without storing usable
 * credentials.
 */
export class AdminSessionService {
  readonly #sessions: AdminSessionRepository;
  readonly #administrators: AdministratorRepository;
  readonly #secret: string;
  readonly #now: () => Date;

  constructor(
    private readonly context: DatabaseContext,
    options: { sessionSecret: string; now?: () => Date },
  ) {
    this.#sessions = new AdminSessionRepository(context.db);
    this.#administrators = new AdministratorRepository(context.db);
    this.#secret = options.sessionSecret;
    this.#now = options.now ?? (() => new Date());
  }

  /** Issues a new opaque token for an administrator and stores only its hash. */
  issue(administratorId: string): IssuedSession {
    const token = generateSessionToken();
    const session = this.#sessions.create({
      id: randomUUID(),
      administratorId,
      tokenHash: hashSessionToken(token, this.#secret),
      expiresAt: new Date(this.#now().getTime() + ADMIN_SESSION_TTL_MS),
    });
    return { session, token };
  }

  /** Resolves a plaintext token into its active session, if any. */
  resolve(token: string): SessionResolution {
    if (!token || token.length > 512) {
      return { ok: false, reason: "not_found" };
    }

    const session = this.#sessions.findByTokenHash(
      hashSessionToken(token, this.#secret),
    );
    if (!session) return { ok: false, reason: "not_found" };
    if (session.status === "revoked") return { ok: false, reason: "revoked" };

    if (session.expiresAt.getTime() <= this.#now().getTime()) {
      this.#sessions.markExpired(session.id, this.#now());
      return { ok: false, reason: "expired" };
    }

    const administrator = this.#administrators.findById(
      session.administratorId,
    );
    if (!administrator) return { ok: false, reason: "not_found" };
    if (administrator.status !== "active") {
      return { ok: false, reason: "administrator_inactive" };
    }

    return { ok: true, session, administrator };
  }

  /** Revokes a single session. */
  revoke(sessionId: string): void {
    this.#sessions.revoke(sessionId, this.#now());
  }

  /** Revokes every active session of an administrator and returns the count. */
  revokeAllForAdministrator(administratorId: string): number {
    return this.#sessions.revokeAllForAdministrator(administratorId, this.#now());
  }
}

class AdminSessionRepository {
  constructor(private readonly db: DatabaseContext["db"]) {}

  findByTokenHash(tokenHash: string): AdminSession | undefined {
    return this.db
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.tokenHash, tokenHash))
      .get();
  }

  create(input: {
    id: string;
    administratorId: string;
    tokenHash: string;
    expiresAt: Date;
  }): AdminSession {
    this.db.insert(adminSessions).values(input).run();
    return this.db
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.id, input.id))
      .get()!;
  }

  revoke(id: string, now: Date): void {
    this.db
      .update(adminSessions)
      .set({ status: "revoked", revokedAt: now, updatedAt: now })
      .where(
        and(eq(adminSessions.id, id), eq(adminSessions.status, "active")),
      )
      .run();
  }

  markExpired(id: string, now: Date): void {
    this.db
      .update(adminSessions)
      .set({ status: "expired", updatedAt: now })
      .where(
        and(eq(adminSessions.id, id), eq(adminSessions.status, "active")),
      )
      .run();
  }

  revokeAllForAdministrator(administratorId: string, now: Date): number {
    const result = this.db
      .update(adminSessions)
      .set({ status: "revoked", revokedAt: now, updatedAt: now })
      .where(
        and(
          eq(adminSessions.administratorId, administratorId),
          eq(adminSessions.status, "active"),
        ),
      )
      .run();
    return Number(result.changes ?? 0);
  }
}
