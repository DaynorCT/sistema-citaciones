import {
  handleCreateAdministrator,
  handleListAdministrators,
} from "@/admin/administrator-handlers";
import { withDefaultAdminRuntime } from "@/admin/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleListAdministrators);
}

export async function POST(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleCreateAdministrator);
}
