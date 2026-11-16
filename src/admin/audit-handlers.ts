import { adminError } from "@/http/errors";
import { requirePermission, requireSession } from "@/http/guard";
import { parseOptionalFilter, parsePagination } from "@/http/query";
import { listResponse } from "@/http/responses";
import { AuditService } from "@/licensing/audit-service";

import { runAdminRequest } from "./runner";
import type { AdminRuntime } from "./runtime";
import { serializeAuditLog } from "./serializers";

const ACTOR_TYPES = ["admin", "system", "teacher", "activation"] as const;
const MAX_FILTER_LENGTH = 100;

export async function handleListAuditLogs(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "audit:read");

    const url = new URL(request.url);
    const page = parsePagination(url);
    const actorType = parseOptionalFilter(url, "actorType", ACTOR_TYPES);
    const action = readTextFilter(url, "action");
    const entityType = readTextFilter(url, "entityType");
    const entityId = readTextFilter(url, "entityId");

    const rows = new AuditService(runtime.context).list({
      ...(actorType ? { actorType } : {}),
      ...(action ? { action } : {}),
      ...(entityType ? { entityType } : {}),
      ...(entityId ? { entityId } : {}),
      limit: page.limit + 1,
      offset: page.offset,
    });

    return listResponse(
      rows.slice(0, page.limit).map(serializeAuditLog),
      page,
      rows.length > page.limit,
    );
  });
}

function readTextFilter(url: URL, name: string): string | undefined {
  const value = url.searchParams.get(name)?.trim();
  if (!value) return undefined;
  if (value.length > MAX_FILTER_LENGTH) {
    throw adminError("VALIDATION_ERROR", { field: name });
  }
  return value;
}
