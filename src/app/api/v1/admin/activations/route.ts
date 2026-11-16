import { handleListActivations } from "@/admin/activation-handlers";
import { withDefaultAdminRuntime } from "@/admin/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleListActivations);
}
