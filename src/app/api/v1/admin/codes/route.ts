import { handleCreateCode, handleListCodes } from "@/admin/code-handlers";
import { withDefaultAdminRuntime } from "@/admin/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleListCodes);
}

export async function POST(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleCreateCode);
}
