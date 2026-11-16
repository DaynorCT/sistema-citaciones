import {
  handleGetLicense,
  handlePatchLicense,
} from "@/admin/license-handlers";
import { withDefaultAdminRuntime } from "@/admin/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  return withDefaultAdminRuntime(request, (req, runtime) =>
    handleGetLicense(req, runtime, id),
  );
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  return withDefaultAdminRuntime(request, (req, runtime) =>
    handlePatchLicense(req, runtime, id),
  );
}
