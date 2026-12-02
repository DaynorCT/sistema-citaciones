import { adminError } from "@/http/errors";
import { readOptionalJsonBody } from "@/http/json";
import { jsonResponse } from "@/http/responses";

import { actualizarConfiguracionSchema } from "./configuracion-schemas";
import { ConfiguracionService } from "./configuracion-service";
import {
  requireCitacionesPermission,
  requireUsuarioSession,
} from "./guard";
import { runCitacionesRequest } from "./runner";
import type { CitacionesRuntime } from "./runtime";

const service = new ConfiguracionService();

export async function handleGetConfiguracion(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "configuracion:read");
    const items = await service.getAll();
    return jsonResponse({ items });
  });
}

export async function handlePatchConfiguracion(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "configuracion:write");

    const body = await readOptionalJsonBody(request);
    const parsed = actualizarConfiguracionSchema.safeParse(body);
    if (!parsed.success) {
      throw adminError("VALIDATION_ERROR", {
        reason: "invalid_body",
        issues: parsed.error.flatten(),
      });
    }

    const items = await service.upsertMany(parsed.data, auth.usuario.id);
    return jsonResponse({ items });
  });
}
