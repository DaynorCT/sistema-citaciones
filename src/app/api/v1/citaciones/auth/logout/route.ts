import { handleCitacionesLogout } from "@/citaciones/auth-handlers";
import { withCitacionesRuntime } from "@/citaciones/runner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  return withCitacionesRuntime(request, handleCitacionesLogout);
}
