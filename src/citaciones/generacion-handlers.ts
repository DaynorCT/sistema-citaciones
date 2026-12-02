import { adminError } from "@/http/errors";
import { readOptionalJsonBody } from "@/http/json";
import { parsePagination } from "@/http/query";
import { jsonResponse, listResponse } from "@/http/responses";

import { parseEstudiantesExcel } from "./excel-import";
import {
  requireCitacionesPermission,
  requireUsuarioSession,
} from "./guard";
import {
  actualizarDatosGeneralesGeneracionSchema,
  actualizarEstadoGeneracionSchema,
  crearGeneracionSchema,
} from "./generacion-schemas";
import {
  serializeGeneracion,
  serializeGeneracionDetalle,
} from "./generacion-serializer";
import { GeneracionService } from "./generacion-service";
import { runCitacionesRequest } from "./runner";
import type { CitacionesRuntime } from "./runtime";

const service = new GeneracionService();

export async function handleListGeneraciones(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "generaciones:read");

    const url = new URL(request.url);
    const page = parsePagination(url);
    const estado = url.searchParams.get("estado") || "ACTIVO";
    if (estado !== "ACTIVO" && estado !== "INACTIVO") {
      throw adminError("VALIDATION_ERROR", { reason: "invalid_estado_filter" });
    }
    if (estado === "INACTIVO") {
      requireCitacionesPermission(auth, "generaciones:write");
    }

    const rows = await service.list({
      limit: page.limit + 1,
      offset: page.offset,
      estado,
    });

    const items = rows
      .slice(0, page.limit)
      .map((row) => ({
        ...serializeGeneracion(row),
        datosGenerales: JSON.parse(row.datosGeneralesJson) as unknown,
      }));

    return listResponse(items, page, rows.length > page.limit);
  });
}

export async function handleCreateGeneracion(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "generaciones:write");

    const body = await readOptionalJsonBody(request);
    const parsed = crearGeneracionSchema.safeParse(body);
    if (!parsed.success) {
      throw adminError("VALIDATION_ERROR", {
        reason: "invalid_body",
        issues: parsed.error.flatten(),
      });
    }

    try {
      const generacion = await service.create(auth.usuario.id, parsed.data);
      const detail = await service.get(generacion.id);
      if (!detail) throw adminError("INTERNAL_ERROR");

      return jsonResponse(
        { item: serializeGeneracion(detail) },
        { status: 201 },
      );
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "plantilla_no_disponible") {
          throw adminError("VALIDATION_ERROR", { reason: "plantilla_inactiva" });
        }
        if (error.message === "plantilla_sin_version") {
          throw adminError("VALIDATION_ERROR", { reason: "plantilla_sin_version" });
        }
      }
      throw error;
    }
  });
}

export async function handlePatchGeneracionEstado(
  request: Request,
  runtime: CitacionesRuntime,
  generacionId: string,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "generaciones:write");

    const body = await readOptionalJsonBody(request);
    const parsed = actualizarEstadoGeneracionSchema.safeParse(body);
    if (!parsed.success) {
      throw adminError("VALIDATION_ERROR", {
        reason: "invalid_body",
        issues: parsed.error.flatten(),
      });
    }

    const updated = await service.updateStatus(
      generacionId,
      auth.usuario.id,
      parsed.data.estado,
    );
    if (!updated) throw adminError("NOT_FOUND");
    const detail = await service.get(generacionId);
    if (!detail) throw adminError("NOT_FOUND");
    return jsonResponse({ item: serializeGeneracionDetalle(detail) });
  });
}

export async function handlePatchGeneracion(
  request: Request,
  runtime: CitacionesRuntime,
  generacionId: string,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "generaciones:write");

    const body = await readOptionalJsonBody(request);
    const parsed = actualizarDatosGeneralesGeneracionSchema.safeParse(body);
    if (!parsed.success) {
      throw adminError("VALIDATION_ERROR", {
        reason: "invalid_body",
        issues: parsed.error.flatten(),
      });
    }

    const updated = await service.updateDetails(
      generacionId,
      auth.usuario.id,
      parsed.data,
    );
    if (!updated) throw adminError("NOT_FOUND");

    const detail = await service.get(generacionId);
    if (!detail) throw adminError("NOT_FOUND");
    return jsonResponse({ item: serializeGeneracion(detail) });
  });
}

export async function handleParseExcelGeneracion(
  request: Request,
  runtime: CitacionesRuntime,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "generaciones:write");

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw adminError("VALIDATION_ERROR", { reason: "invalid_multipart" });
    }

    const file = form.get("archivo");
    if (!(file instanceof File) || file.size === 0) {
      throw adminError("VALIDATION_ERROR", { reason: "archivo_requerido" });
    }

    if (file.size > 8 * 1024 * 1024) {
      throw adminError("VALIDATION_ERROR", { reason: "archivo_muy_grande" });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const resultado = await parseEstudiantesExcel(buffer);

    return jsonResponse({
      filas: resultado.filas,
      advertencias: resultado.advertencias,
    });
  });
}

export async function handleGetGeneracionPdf(
  request: Request,
  runtime: CitacionesRuntime,
  generacionId: string,
): Promise<Response> {
  return runCitacionesRequest(request, runtime, async () => {
    const auth = await requireUsuarioSession(request, runtime);
    requireCitacionesPermission(auth, "generaciones:read");

    const pdf = await service.renderDocumentoPdf(generacionId);
    if (!pdf) throw adminError("NOT_FOUND");

    const disposition =
      new URL(request.url).searchParams.get("inline") === "1"
        ? "inline"
        : "attachment";

    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `${disposition}; filename="citaciones-${generacionId}.pdf"`,
        "cache-control": "no-store",
      },
    });
  });
}

