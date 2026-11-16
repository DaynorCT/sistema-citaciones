import {
  handleCreateTeacher,
  handleListTeachers,
  handlePatchTeacher,
} from "@/admin/teacher-handlers";
import { withDefaultAdminRuntime } from "@/admin/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleListTeachers);
}

export async function POST(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, handleCreateTeacher);
}

export async function PATCH(request: Request): Promise<Response> {
  return withDefaultAdminRuntime(request, (req, runtime) =>
    handlePatchTeacher(req, runtime),
  );
}
