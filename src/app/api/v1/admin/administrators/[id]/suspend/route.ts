import { handleSuspendAdministrator } from "@/admin/administrator-handlers";
import { withDefaultAdminRuntime } from "@/admin/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  return withDefaultAdminRuntime(request, (req, runtime) =>
    handleSuspendAdministrator(req, runtime, id),
  );
}
