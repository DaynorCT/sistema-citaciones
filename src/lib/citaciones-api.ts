/**
 * Browser client for the citations API (session cookie, same origin).
 */

import {
  AdminApiError,
  buildQuery,
  type ListResult,
  type LoginResult,
  type SessionResult,
} from "@/lib/admin-api";

import type { ConfigKey } from "@/citaciones/configuracion-schemas";
import type { DestinatarioGeneracion } from "@/citaciones/generacion-schemas";

export const CITACIONES_API_PREFIX = "/api/v1/citaciones";

export interface PlantillaVariable {
  id: string;
  nombreInterno: string;
  etiqueta: string;
  tipo: string;
  descripcion: string | null;
  obligatorio: boolean;
  alcance: string;
  orden: number;
}

export interface PlantillaVersionDetalle {
  numeroVersion: number;
  html: string;
  css: string;
  proyectoGrapes: string;
  variables: PlantillaVariable[];
}

export interface Plantilla {
  id: string;
  nombre: string;
  descripcion: string | null;
  estado: "ACTIVO" | "INACTIVO";
  citacionesPorPagina: number;
  tamanoPagina: string;
  orientacion: string;
  versionActual: number;
  usuarioCreacionId: string;
  usuarioCreacionNombre: string;
  fechaCreacion: string;
  usuarioModificacionId: string | null;
  usuarioModificacionNombre: string | null;
  fechaModificacion: string;
  tieneGeneraciones: boolean;
  motorPdf: string;
  citacionTitulo: string;
  cantidadVariables: number;
  pdfEtiquetaNombre: string;
  pdfEtiquetaCurso: string;
  pdfTextoCierre: string;
  pdfSimboloTema: string;
  pdfInvitacionResumen: string;
  pdfEtiquetaTemaRendimiento: string;
  pdfEtiquetaTemaComportamiento: string;
  pdfEtiquetaTemaOtros: string;
}

export interface PlantillaDetalle extends Plantilla {
  version: PlantillaVersionDetalle;
}

export interface CitacionesDashboardSummary {
  plantillas: { activas: number; total: number };
  generaciones: {
    total: number;
    recientes: {
      id: string;
      nombre: string;
      cantidadEstudiantes: number;
      creadoEn: string;
      plantilla: { nombre: string };
    }[];
  };
  generatedAt: string;
}

export type ConfiguracionItems = Record<ConfigKey, string>;

export interface CrearPlantillaInput {
  nombre: string;
  descripcion?: string;
  citacionesPorPagina?: number;
  tamanoPagina?: "A4" | "carta";
  orientacion?: "vertical" | "horizontal";
  motorPdf?: "aula_abierta";
  contenidoInicial?: ActualizarPlantillaInput["contenido"];
}

export interface Generacion {
  id: string;
  nombre: string;
  plantillaId: string;
  plantillaVersionId: string;
  cantidadEstudiantes: number;
  creadoEn: string;
  estado: "ACTIVO" | "INACTIVO";
  usuarioCreacionId: string;
  usuarioModificacionId: string | null;
  actualizadoEn: string;
  datosGenerales?: {
    fechaEmision: string;
    fechaReunion: string;
    horaReunion: string;
    lugarReunion?: string;
    temaRendimiento?: boolean;
    temaComportamiento?: boolean;
    temaOtros?: boolean;
    textoOtros?: string;
  };
  plantilla: { nombre: string };
  plantillaVersion: { numeroVersion: number };
}

export interface CrearGeneracionInput {
  nombre: string;
  plantillaId: string;
  datosGenerales: {
    fechaEmision: string;
    fechaReunion: string;
    horaReunion: string;
    lugarReunion?: string;
    temaRendimiento?: boolean;
    temaComportamiento?: boolean;
    temaOtros?: boolean;
    textoOtros?: string;
  };
  destinatarios: DestinatarioGeneracion[];
}

export interface ActualizarPlantillaInput {
  nombre?: string;
  descripcion?: string | null;
  estado?: "ACTIVO" | "INACTIVO";
  citacionesPorPagina?: number;
  tamanoPagina?: "A4" | "carta";
  orientacion?: "vertical" | "horizontal";
  contenido?: {
    html?: string;
    css?: string;
    proyectoGrapes?: string;
    pdf?: {
      citacion_titulo?: string;
      texto_cierre?: string;
      etiqueta_nombre?: string;
      etiqueta_curso?: string;
      texto_invitacion?: string;
      texto_fin_sin_temas?: string;
      texto_fin_con_temas?: string;
      simbolo_tema?: string;
      etiqueta_tema_rendimiento?: string;
      etiqueta_tema_comportamiento?: string;
      etiqueta_tema_otros?: string;
    };
  };
}

function isErrorEnvelope(
  payload: unknown,
): payload is { error: { code: string; message: string } } {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof (payload as { error: unknown }).error === "object"
  );
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export function createCitacionesApiClient(
  options: { fetchImpl?: typeof fetch } = {},
) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  async function request<T>(
    path: string,
    init: { method?: string; body?: unknown; query?: object } = {},
  ): Promise<T> {
    const url = `${CITACIONES_API_PREFIX}${path}${buildQuery(init.query)}`;
    const headers = new Headers({ accept: "application/json" });
    if (init.body !== undefined) headers.set("content-type", "application/json");

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: init.method ?? (init.body === undefined ? "GET" : "POST"),
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        credentials: "include",
        cache: "no-store",
      });
    } catch {
      throw new AdminApiError(
        "NETWORK_ERROR",
        "No se pudo conectar con el servidor.",
        0,
      );
    }

    const payload = await readJson(response);
    if (!response.ok) {
      const envelope = isErrorEnvelope(payload) ? payload.error : undefined;
      throw new AdminApiError(
        envelope?.code ?? "UNKNOWN_ERROR",
        envelope?.message ?? "Ocurrió un error inesperado.",
        response.status,
      );
    }

    return payload as T;
  }

  return {
    login: (input: { email: string; password: string }) =>
      request<LoginResult>("/auth/login", { method: "POST", body: input }),

    logout: () =>
      request<{ ok: boolean }>("/auth/logout", { method: "POST", body: {} }),

    me: () => request<SessionResult>("/auth/me"),

    dashboard: () => request<CitacionesDashboardSummary>("/dashboard"),

    getConfiguracion: () =>
      request<{ items: ConfiguracionItems }>("/configuracion").then(
        (p) => p.items,
      ),

    updateConfiguracion: (items: Partial<ConfiguracionItems>) =>
      request<{ items: ConfiguracionItems }>("/configuracion", {
        method: "PATCH",
        body: items,
      }).then((p) => p.items),

    listPlantillas: (params?: {
      limit?: number;
      offset?: number;
      estado?: "ACTIVO" | "INACTIVO";
    }) => request<ListResult<Plantilla>>("/plantillas", { query: params }),

    createPlantilla: (input: CrearPlantillaInput) =>
      request<{ item: Plantilla }>("/plantillas", {
        method: "POST",
        body: input,
      }).then((p) => p.item),

    getPlantilla: (id: string) =>
      request<{ item: PlantillaDetalle }>(
        `/plantillas/${encodeURIComponent(id)}`,
      ).then((p) => p.item),

    updatePlantilla: (id: string, input: ActualizarPlantillaInput) =>
      request<{ item: PlantillaDetalle }>(
        `/plantillas/${encodeURIComponent(id)}`,
        { method: "PATCH", body: input },
      ).then((p) => p.item),

    deletePlantilla: (id: string) =>
      request<{ ok: boolean }>(`/plantillas/${encodeURIComponent(id)}`, {
        method: "DELETE",
        body: {},
      }),

    duplicatePlantilla: (id: string) =>
      request<{ item: Plantilla }>(
        `/plantillas/${encodeURIComponent(id)}/duplicate`,
        { method: "POST", body: {} },
      ).then((p) => p.item),

    listGeneraciones: (params?: { limit?: number; offset?: number; estado?: Generacion["estado"] }) =>
      request<ListResult<Generacion>>("/generaciones", { query: params }),

    createGeneracion: (input: CrearGeneracionInput) =>
      request<{ item: Generacion }>("/generaciones", {
        method: "POST",
        body: input,
      }).then((p) => p.item),

    updateGeneracionStatus: (id: string, estado: Generacion["estado"]) =>
      request<{ item: Generacion }>(`/generaciones/${encodeURIComponent(id)}`, {
        method: "DELETE",
        body: { estado },
      }).then((p) => p.item),

    updateGeneracionDetails: (
      id: string,
      datosGenerales: Partial<NonNullable<Generacion["datosGenerales"]>>,
    ) =>
      request<{ item: Generacion }>(`/generaciones/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: datosGenerales,
      }).then((p) => p.item),

    parseExcelEstudiantes: async (archivo: File) => {
      const form = new FormData();
      form.set("archivo", archivo);
      const url = `${CITACIONES_API_PREFIX}/generaciones/parse-excel`;
      let response: Response;
      try {
        response = await fetchImpl(url, {
          method: "POST",
          body: form,
          credentials: "include",
          cache: "no-store",
        });
      } catch {
        throw new AdminApiError(
          "NETWORK_ERROR",
          "No se pudo conectar con el servidor.",
          0,
        );
      }
      const payload = await readJson(response);
      if (!response.ok) {
        const envelope = isErrorEnvelope(payload) ? payload.error : undefined;
        throw new AdminApiError(
          envelope?.code ?? "UNKNOWN_ERROR",
          envelope?.message ?? "Ocurrió un error inesperado.",
          response.status,
        );
      }
      return payload as {
        filas: CrearGeneracionInput["destinatarios"];
        advertencias: string[];
      };
    },

    pdfGeneracionUrl: (id: string, inline = false) =>
      `${CITACIONES_API_PREFIX}/generaciones/${encodeURIComponent(id)}/pdf${inline ? "?inline=1" : ""}`,
  };
}
