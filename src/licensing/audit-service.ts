import type { DatabaseContext } from "@/db/client";
import type { AuditLog } from "@/db/schema";

import { AuditRepository } from "./repositories";

export class AuditService {
  readonly #repository: AuditRepository;

  constructor(context: DatabaseContext) {
    this.#repository = new AuditRepository(context.db);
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
    return this.#repository.list(options);
  }
}
