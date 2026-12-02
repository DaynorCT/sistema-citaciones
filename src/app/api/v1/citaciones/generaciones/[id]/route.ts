import {
  handlePatchGeneracion,
  handlePatchGeneracionEstado,
} from "@/citaciones/generacion-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  return withCitacionesRuntime(request, (req, runtime) =>
    handlePatchGeneracion(req, runtime, id),
  );
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  return withCitacionesRuntime(request, (req, runtime) =>
    handlePatchGeneracionEstado(req, runtime, id),
  );
}
