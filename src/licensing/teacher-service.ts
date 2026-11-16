import { randomUUID } from "node:crypto";

import type { DatabaseContext } from "@/db/client";
import type { Teacher } from "@/db/schema";

import { DomainError } from "./errors";
import {
  AuditRepository,
  TeacherRepository,
  type AuditActor,
} from "./repositories";
import { inImmediateTransaction } from "./transaction";

export interface CreateTeacherInput {
  externalId: string;
  email?: string | null;
  displayName: string;
}

export interface UpdateTeacherInput {
  email?: string | null;
  displayName?: string;
  status?: "active" | "suspended";
}

export class TeacherService {
  readonly #teachers: TeacherRepository;
  readonly #audits: AuditRepository;

  constructor(private readonly context: DatabaseContext) {
    this.#teachers = new TeacherRepository(context.db);
    this.#audits = new AuditRepository(context.db);
  }

  get(id: string): Teacher | undefined {
    return this.#teachers.findById(id);
  }

  list(options: { status?: string; limit?: number; offset?: number } = {}): Teacher[] {
    return this.#teachers.list(options);
  }

  create(input: CreateTeacherInput, actor: AuditActor): Teacher {
    const externalId = input.externalId.trim();
    const displayName = input.displayName.trim();
    const email = normalizeEmail(input.email);

    if (!externalId || externalId.length > 200) {
      throw new DomainError("INVALID_TEACHER", "Teacher externalId is invalid.");
    }
    if (!displayName || displayName.length > 200) {
      throw new DomainError("INVALID_TEACHER", "Teacher displayName is invalid.");
    }
    if (email && !isEmail(email)) {
      throw new DomainError("INVALID_TEACHER", "Teacher email is invalid.");
    }

    return inImmediateTransaction(this.context, () => {
      const teacher = this.#teachers.create({
        id: randomUUID(),
        externalId,
        email,
        displayName,
      });
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action: "teacher.created",
        entityType: "teacher",
        entityId: teacher.id,
      });
      return teacher;
    });
  }

  update(id: string, input: UpdateTeacherInput, actor: AuditActor): Teacher {
    return inImmediateTransaction(this.context, () => {
      const teacher = this.#teachers.findById(id);
      if (!teacher) {
        throw new DomainError("TEACHER_NOT_FOUND", "Teacher was not found.");
      }

      const email =
        input.email === undefined ? teacher.email : normalizeEmail(input.email);
      const displayName =
        input.displayName === undefined
          ? teacher.displayName
          : input.displayName.trim();
      if (!displayName || displayName.length > 200) {
        throw new DomainError(
          "INVALID_TEACHER",
          "Teacher displayName is invalid.",
        );
      }
      if (email && !isEmail(email)) {
        throw new DomainError("INVALID_TEACHER", "Teacher email is invalid.");
      }

      const updated = this.#teachers.update(id, {
        ...(input.email !== undefined ? { email } : {}),
        ...(input.displayName !== undefined ? { displayName } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      })!;
      this.#audits.create({
        id: randomUUID(),
        actorType: actor.type,
        actorId: actor.id ?? null,
        action: "teacher.updated",
        entityType: "teacher",
        entityId: id,
      });
      return updated;
    });
  }
}

function normalizeEmail(email: string | null | undefined): string | null {
  const normalized = email?.trim().toLowerCase() ?? "";
  return normalized || null;
}

function isEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

