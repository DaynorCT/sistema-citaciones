import {
  handleDeletePlantilla,
  handleGetPlantilla,
  handlePatchPlantilla,
} from "@/citaciones/plantilla-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return withCitacionesRuntime(request, (req, runtime) =>
    handleGetPlantilla(req, runtime, id),
  );
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return withCitacionesRuntime(request, (req, runtime) =>
    handlePatchPlantilla(req, runtime, id),
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return withCitacionesRuntime(request, (req, runtime) =>
    handleDeletePlantilla(req, runtime, id),
  );
}
