import { EstadoRegistro } from "@prisma/client";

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
import { mergePdfEnProyectoGrapes } from "./plantilla-pdf-meta";
import {
  serializePlantilla,
  serializePlantillaDetalle,
} from "./plantilla-serializer";

const service = new PlantillaService();

function parseEstadoFilter(url: URL): EstadoRegistro | undefined {
  const raw = url.searchParams.get("estado");
  if (raw === null || raw === "") return undefined;
  if (raw === EstadoRegistro.ACTIVO || raw === EstadoRegistro.INACTIVO) return raw;
  throw adminError("VALIDATION_ERROR", { reason: "invalid_estado_filter" });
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
    const estado = parseEstadoFilter(url);

    const rows = await service.list({
      limit: page.limit + 1,
      offset: page.offset,
      estado,
    });

    const items = rows
      .slice(0, page.limit)
      .map(({ plantilla, tieneGeneraciones, versionActual }) =>
        serializePlantilla(plantilla, tieneGeneraciones, versionActual),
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

    const plantilla = await service.create(parsed.data, auth.usuario.id);
    const detail = await service.get(plantilla.id);
    if (!detail) throw adminError("INTERNAL_ERROR");
    const tieneGeneraciones = detail.tieneGeneraciones;

    return jsonResponse(
      { item: serializePlantilla(detail.plantilla, tieneGeneraciones) },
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

    const detail = await service.getWithVersionActual(plantillaId);
    if (!detail) throw adminError("NOT_FOUND");

    return jsonResponse({
      item: serializePlantillaDetalle(
        detail.plantilla,
        detail.version,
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

    const { contenido, ...meta } = parsed.data;

    if (Object.keys(meta).length > 0) {
      const updatedMeta = await service.update(plantillaId, meta, auth.usuario.id);
      if (!updatedMeta) throw adminError("NOT_FOUND");
    }

    if (contenido) {
      let proyectoGrapes = contenido.proyectoGrapes;
      if (contenido.pdf) {
        const detail = await service.getWithVersionActual(plantillaId);
        if (!detail) throw adminError("NOT_FOUND");
        const base = proyectoGrapes ?? detail.version.proyectoGrapes;
        const pdfPatch: Record<string, string | undefined> = {};
        if (contenido.pdf.citacion_titulo !== undefined) {
          pdfPatch.citacion_titulo = contenido.pdf.citacion_titulo;
        }
        if (contenido.pdf.texto_cierre !== undefined) {
          pdfPatch.texto_cierre = contenido.pdf.texto_cierre;
        }
        if (contenido.pdf.etiqueta_nombre !== undefined) {
          pdfPatch.etiqueta_nombre = contenido.pdf.etiqueta_nombre;
        }
        if (contenido.pdf.etiqueta_curso !== undefined) {
          pdfPatch.etiqueta_curso = contenido.pdf.etiqueta_curso;
        }
        if (contenido.pdf.texto_invitacion !== undefined) {
          pdfPatch.texto_invitacion = contenido.pdf.texto_invitacion;
        }
        if (contenido.pdf.texto_fin_sin_temas !== undefined) {
          pdfPatch.texto_fin_sin_temas = contenido.pdf.texto_fin_sin_temas;
        }
        if (contenido.pdf.texto_fin_con_temas !== undefined) {
          pdfPatch.texto_fin_con_temas = contenido.pdf.texto_fin_con_temas;
        }
        if (contenido.pdf.simbolo_tema !== undefined) {
          pdfPatch.simbolo_tema = contenido.pdf.simbolo_tema;
        }
        if (contenido.pdf.etiqueta_tema_rendimiento !== undefined) {
          pdfPatch.etiqueta_tema_rendimiento =
            contenido.pdf.etiqueta_tema_rendimiento;
        }
        if (contenido.pdf.etiqueta_tema_comportamiento !== undefined) {
          pdfPatch.etiqueta_tema_comportamiento =
            contenido.pdf.etiqueta_tema_comportamiento;
        }
        if (contenido.pdf.etiqueta_tema_otros !== undefined) {
          pdfPatch.etiqueta_tema_otros = contenido.pdf.etiqueta_tema_otros;
        }
        proyectoGrapes = mergePdfEnProyectoGrapes(base, pdfPatch);
      }

      const updatedContent = await service.updateContenidoVersion(
        plantillaId,
        {
          html: contenido.html,
          css: contenido.css,
          proyectoGrapes,
        },
        auth.usuario.id,
      );
      if (!updatedContent) throw adminError("NOT_FOUND");
    }

    const detail = await service.getWithVersionActual(plantillaId);
    if (!detail) throw adminError("NOT_FOUND");

    return jsonResponse({
      item: serializePlantillaDetalle(
        detail.plantilla,
        detail.version,
        detail.tieneGeneraciones,
      ),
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

    await service.softDelete(plantillaId, auth.usuario.id);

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

    const copy = await service.duplicate(plantillaId, auth.usuario.id);
    if (!copy) throw adminError("NOT_FOUND");
    const detail = await service.get(copy.id);
    if (!detail) throw adminError("INTERNAL_ERROR");

    return jsonResponse(
      { item: serializePlantilla(detail.plantilla, detail.tieneGeneraciones) },
      { status: 201 },
    );
  });
}
