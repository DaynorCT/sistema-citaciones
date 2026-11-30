import {
  handleGetConfiguracion,
  handlePatchConfiguracion,
} from "@/citaciones/configuracion-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withCitacionesRuntime(request, handleGetConfiguracion);
}

export async function PATCH(request: Request): Promise<Response> {
  return withCitacionesRuntime(request, handlePatchConfiguracion);
}
