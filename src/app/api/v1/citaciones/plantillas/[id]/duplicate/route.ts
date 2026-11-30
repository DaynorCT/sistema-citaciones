import { handleDuplicatePlantilla } from "@/citaciones/plantilla-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return withCitacionesRuntime(request, (req, runtime) =>
    handleDuplicatePlantilla(req, runtime, id),
  );
}
