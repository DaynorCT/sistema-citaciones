import { handleParseExcelGeneracion } from "@/citaciones/generacion-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  return withCitacionesRuntime(request, handleParseExcelGeneracion);
}
