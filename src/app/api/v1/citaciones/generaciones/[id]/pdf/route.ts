import { handleGetGeneracionPdf } from "@/citaciones/generacion-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const maxDuration = 60;

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  return withCitacionesRuntime(request, (req, runtime) =>
    handleGetGeneracionPdf(req, runtime, id),
  );
}
