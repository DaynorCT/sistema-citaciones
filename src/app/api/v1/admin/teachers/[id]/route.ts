import { handlePatchTeacher } from "@/admin/teacher-handlers";
import { withDefaultAdminRuntime } from "@/admin/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  return withDefaultAdminRuntime(request, (req, runtime) =>
    handlePatchTeacher(req, runtime, id),
  );
}
