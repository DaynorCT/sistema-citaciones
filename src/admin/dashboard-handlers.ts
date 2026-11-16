import { requirePermission, requireSession } from "@/http/guard";
import { jsonResponse } from "@/http/responses";

import { AdminQueryService } from "./queries";
import { runAdminRequest } from "./runner";
import type { AdminRuntime } from "./runtime";

/** Aggregate counters for the dashboard. No row level data is returned. */
export async function handleDashboard(
  request: Request,
  runtime: AdminRuntime,
): Promise<Response> {
  return runAdminRequest(request, runtime, async () => {
    const auth = await requireSession(request, runtime);
    requirePermission(auth, "dashboard:read");

    const summary = new AdminQueryService(runtime.context).dashboardSummary(
      runtime.now(),
    );

    return jsonResponse(summary);
  });
}
