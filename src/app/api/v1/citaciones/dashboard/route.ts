import { handleCitacionesDashboard } from "@/citaciones/dashboard-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withCitacionesRuntime(request, handleCitacionesDashboard);
}
