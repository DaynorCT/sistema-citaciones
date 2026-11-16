import { and, asc, eq, sql } from "drizzle-orm";

import type { AppDatabase } from "@/db/client";
import { administrators, type Administrator } from "@/db/schema";

export interface AdministratorListOptions {
  limit?: number;
  offset?: number;
  status?: string;
}

/**
 * Read/write access to the `administrators` table.
 *
 * Password hashes never leave this repository: the admin API serializes
 * administrators through dedicated mappers.
 */
export class AdministratorRepository {
  constructor(private readonly db: AppDatabase) {}

  findById(id: string): Administrator | undefined {
    return this.db
      .select()
      .from(administrators)
      .where(eq(administrators.id, id))
      .get();
  }

  findByEmail(email: string): Administrator | undefined {
    return this.db
      .select()
      .from(administrators)
      .where(eq(administrators.email, email))
      .get();
  }

  list(options: AdministratorListOptions = {}): Administrator[] {
    const query = this.db.select().from(administrators);
    if (options.status) {
      query.where(eq(administrators.status, options.status));
    }
    query.orderBy(asc(administrators.createdAt), asc(administrators.id));
    if (options.offset !== undefined) query.offset(options.offset);
    query.limit(options.limit ?? 100);
    return query.all();
  }

  create(input: {
    id: string;
    email: string;
    name: string;
    passwordHash: string;
    role: string;
    status: "active" | "suspended";
  }): Administrator {
    this.db.insert(administrators).values(input).run();
    return this.findById(input.id)!;
  }

  update(
    id: string,
    patch: Partial<{
      name: string;
      passwordHash: string;
      role: string;
      status: "active" | "suspended";
    }>,
  ): Administrator | undefined {
    this.db
      .update(administrators)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(administrators.id, id))
      .run();
    return this.findById(id);
  }

  /** Counts the active super administrators, optionally excluding one of them. */
  countActiveSuperAdmins(excludeId?: string): number {
    const conditions = [
      sql`${administrators.role} = 'super_admin'`,
      sql`${administrators.status} = 'active'`,
    ];
    if (excludeId) {
      conditions.push(sql`${administrators.id} != ${excludeId}`);
    }

    const result = this.db
      .select({ count: sql<number>`count(*)` })
      .from(administrators)
      .where(and(...conditions))
      .get();
    return Number(result?.count ?? 0);
  }
}
