import { adminError } from "@/http/errors";
import { readOptionalJsonBody } from "@/http/json";
import { parsePagination } from "@/http/query";
import { jsonResponse, listResponse } from "@/http/responses";

import {
  requireCitacionesPermission,
  requireCitacionesWrite,
  requireUsuarioSession,
} from "./guard";
import { runCitacionesRequest } from "./runner";
import type { CitacionesRuntime } from "./runtime";
import {
  actualizarPlantillaSchema,
  crearPlantillaSchema,
} from "./plantilla-schemas";
import { PlantillaService } from "./plantilla-service";
import { serializePlantilla } from "./plantilla-serializer";

const service = new PlantillaService();

function parseActivaFilter(url: URL): boolean | undefined {
  const raw = url.searchParams.get("activa");
  if (raw === null || raw === "") return undefined;
  if (raw === "true" || raw === "1") return true;
  if (raw === "false" || raw === "0") return false;
  throw adminError("VALIDATION_ERROR", { reason: "invalid_activa_filter" });
}

export async function handleListPlantillas(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "plantillas:read");

    const url = new URL(request.url);
    const page = parsePagination(url);
    const activa = parseActivaFilter(url);

    const rows = await service.list({
      limit: page.limit + 1,
      offset: page.offset,
      activa,
    });

    const items = rows
      .slice(0, page.limit)
      .map(({ plantilla, tieneGeneraciones }) =>
        serializePlantilla(plantilla, tieneGeneraciones),
      );

    return listResponse(items, page, rows.length > page.limit);
  });
}

export async function handleCreatePlantilla(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "plantillas:write");

    const body = await readOptionalJsonBody(request);
    const parsed = crearPlantillaSchema.safeParse(body);
    if (!parsed.success) {
      throw adminError("VALIDATION_ERROR", {
        reason: "invalid_body",
        issues: parsed.error.flatten(),
      });
    }

    const plantilla = await service.create(parsed.data);
    const detail = await service.get(plantilla.id);
    const tieneGeneraciones = detail?.tieneGeneraciones ?? false;

    return jsonResponse(
      { item: serializePlantilla(plantilla, tieneGeneraciones) },
      { status: 201 },
    );
  });
}

export async function handleGetPlantilla(
  request: Request,
  runtime: CitacionesRuntime,
  plantillaId: string,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "plantillas:read");

    const detail = await service.get(plantillaId);
    if (!detail) throw adminError("NOT_FOUND");

    return jsonResponse({
      item: serializePlantilla(
        detail.plantilla,
        detail.tieneGeneraciones,
      ),
    });
  });
}

export async function handlePatchPlantilla(
  request: Request,
  runtime: CitacionesRuntime,
  plantillaId: string,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "plantillas:write");

    const body = await readOptionalJsonBody(request);
    const parsed = actualizarPlantillaSchema.safeParse(body);
    if (!parsed.success) {
      throw adminError("VALIDATION_ERROR", {
        reason: "invalid_body",
        issues: parsed.error.flatten(),
      });
    }

    const updated = await service.update(plantillaId, parsed.data);
    if (!updated) throw adminError("NOT_FOUND");

    const detail = await service.get(plantillaId);
    const tieneGeneraciones = detail?.tieneGeneraciones ?? false;

    return jsonResponse({
      item: serializePlantilla(updated, tieneGeneraciones),
    });
  });
}

export async function handleDeletePlantilla(
  request: Request,
  runtime: CitacionesRuntime,
  plantillaId: string,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "plantillas:write");

    const detail = await service.get(plantillaId);
    if (!detail) throw adminError("NOT_FOUND");

    await service.softDelete(plantillaId);

    return jsonResponse({ ok: true });
  });
}

export async function handleDuplicatePlantilla(
  request: Request,
  runtime: CitacionesRuntime,
  plantillaId: string,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "plantillas:write");

    const copy = await service.duplicate(plantillaId);
    if (!copy) throw adminError("NOT_FOUND");

    return jsonResponse(
      { item: serializePlantilla(copy, false) },
      { status: 201 },
    );
  });
}
