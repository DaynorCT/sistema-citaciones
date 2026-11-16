import { and, asc, desc, eq, sql } from "drizzle-orm";

import type { DatabaseContext } from "@/db/client";
import {
  activationCodes,
  activations,
  auditLogs,
  licenses,
  teachers,
  type Activation,
  type ActivationCode,
} from "@/db/schema";

export interface AdminListOptions {
  limit: number;
  offset: number;
}

export interface AdminListResult<T> {
  items: T[];
  hasMore: boolean;
}

export interface DashboardSummary {
  teachers: { total: number };
  licenses: {
    total: number;
    active: number;
    suspended: number;
    revoked: number;
    expired: number;
  };
  codes: {
    total: number;
    available: number;
    redeemed: number;
    revoked: number;
    expired: number;
  };
  activations: {
    total: number;
    active: number;
    revoked: number;
    released: number;
    expired: number;
  };
  audit: { events: number };
  generatedAt: string;
}

/**
 * Read-only queries that the admin panel needs and the licensing domain does
 * not expose: paginated activation code and device activation listings plus
 * the aggregate counts of the dashboard.
 *
 * Every query is bounded by a limit and an offset.
 */
export class AdminQueryService {
  constructor(private readonly context: DatabaseContext) {}

  listCodes(
    options: AdminListOptions & { licenseId?: string; status?: string },
  ): AdminListResult<ActivationCode> {
    const filters = [];
    if (options.licenseId) {
      filters.push(eq(activationCodes.licenseId, options.licenseId));
    }
    if (options.status) {
      filters.push(eq(activationCodes.status, options.status));
    }

    const query = this.context.db
      .select()
      .from(activationCodes)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(activationCodes.createdAt), asc(activationCodes.id))
      .limit(options.limit + 1)
      .offset(options.offset);

    const rows = query.all();
    return {
      items: rows.slice(0, options.limit),
      hasMore: rows.length > options.limit,
    };
  }

  listActivations(
    options: AdminListOptions & {
      licenseId?: string;
      teacherId?: string;
      status?: string;
    },
  ): AdminListResult<Activation> {
    const filters = [];
    if (options.licenseId) {
      filters.push(eq(activations.licenseId, options.licenseId));
    }
    if (options.teacherId) {
      filters.push(eq(activations.teacherId, options.teacherId));
    }
    if (options.status) {
      filters.push(eq(activations.status, options.status));
    }

    const query = this.context.db
      .select()
      .from(activations)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(activations.activatedAt), asc(activations.id))
      .limit(options.limit + 1)
      .offset(options.offset);

    const rows = query.all();
    return {
      items: rows.slice(0, options.limit),
      hasMore: rows.length > options.limit,
    };
  }

  /** Aggregate counts for the dashboard. No row level data is returned. */
  dashboardSummary(now: Date = new Date()): DashboardSummary {
    const licenseCounts = this.context.db
      .select({ status: licenses.status, count: sql<number>`count(*)` })
      .from(licenses)
      .groupBy(licenses.status)
      .all();
    const codeCounts = this.context.db
      .select({ status: activationCodes.status, count: sql<number>`count(*)` })
      .from(activationCodes)
      .groupBy(activationCodes.status)
      .all();
    const activationCounts = this.context.db
      .select({ status: activations.status, count: sql<number>`count(*)` })
      .from(activations)
      .groupBy(activations.status)
      .all();

    const teacherTotal = this.context.db
      .select({ count: sql<number>`count(*)` })
      .from(teachers)
      .get();
    const auditTotal = this.context.db
      .select({ count: sql<number>`count(*)` })
      .from(auditLogs)
      .get();

    return {
      teachers: { total: Number(teacherTotal?.count ?? 0) },
      licenses: {
        ...toStatusCounts(licenseCounts, [
          "active",
          "suspended",
          "revoked",
          "expired",
        ]),
        total: sumCounts(licenseCounts),
      },
      codes: {
        ...toStatusCounts(codeCounts, [
          "available",
          "redeemed",
          "revoked",
          "expired",
        ]),
        total: sumCounts(codeCounts),
      },
      activations: {
        ...toStatusCounts(activationCounts, [
          "active",
          "revoked",
          "released",
          "expired",
        ]),
        total: sumCounts(activationCounts),
      },
      audit: { events: Number(auditTotal?.count ?? 0) },
      generatedAt: now.toISOString(),
    };
  }
}

function toStatusCounts<T extends string>(
  rows: { status: string; count: number }[],
  statuses: readonly T[],
): Record<T, number> {
  const counts = {} as Record<T, number>;
  for (const status of statuses) counts[status] = 0;

  for (const row of rows) {
    if ((statuses as readonly string[]).includes(row.status)) {
      counts[row.status as T] = Number(row.count ?? 0);
    }
  }

  return counts;
}

function sumCounts(rows: { status: string; count: number }[]): number {
  return rows.reduce((total, row) => total + Number(row.count ?? 0), 0);
}
