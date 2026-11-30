import {
  handleCreatePlantilla,
  handleListPlantillas,
} from "@/citaciones/plantilla-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withCitacionesRuntime(request, handleListPlantillas);
}

export async function POST(request: Request): Promise<Response> {
  return withCitacionesRuntime(request, handleCreatePlantilla);
}
