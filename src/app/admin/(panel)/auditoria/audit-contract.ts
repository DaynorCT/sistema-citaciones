import type {
  AuditActorType,
  ListResult,
} from "@/lib/admin-api";
import { DEFAULT_PAGE_LIMIT } from "@/lib/admin-ui";

export const AUDIT_ACTOR_FILTERS: readonly {
  value: "" | AuditActorType;
  label: string;
}[] = [
  { value: "", label: "Todos" },
  { value: "admin", label: "Administradores" },
  { value: "system", label: "Sistema" },
  { value: "teacher", label: "Docentes" },
  { value: "activation", label: "Activaciones" },
];

export interface AuditFilters {
  actorType: "" | AuditActorType;
  action?: string;
  entityType?: string;
  entityId?: string;
  offset: number;
  limit?: number;
}

export interface AuditQuery {
  limit: number;
  offset: number;
  actorType?: AuditActorType;
  action?: string;
  entityType?: string;
  entityId?: string;
}

export function parseAuditActorType(
  value: string | null | undefined,
): "" | AuditActorType {
  if (!value) return "";
  const found = AUDIT_ACTOR_FILTERS.find((filter) => filter.value === value);
  return found ? found.value : "";
}

export function parseAuditText(
  value: string | null | undefined,
  maxLength = 100,
): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= maxLength ? trimmed : undefined;
}

export function buildAuditQuery(filters: AuditFilters): AuditQuery {
  const query: AuditQuery = {
    limit: filters.limit ?? DEFAULT_PAGE_LIMIT,
    offset: Math.max(0, filters.offset),
  };
  if (filters.actorType) query.actorType = filters.actorType;
  if (filters.action) query.action = filters.action;
  if (filters.entityType) query.entityType = filters.entityType;
  if (filters.entityId) query.entityId = filters.entityId;
  return query;
}

export type ListAuditFn = (params: {
  limit: number;
  offset: number;
  actorType?: AuditActorType;
  action?: string;
  entityType?: string;
  entityId?: string;
}) => Promise<ListResult<import("@/lib/admin-api").AuditLog>>;
