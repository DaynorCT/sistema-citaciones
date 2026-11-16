import {
  handleCreateLicense,
  handleListLicenses,
} from "@/admin/license-handlers";
import { withDefaultAdminRuntime } from "@/admin/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleListLicenses);
}

export async function POST(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleCreateLicense);
}
