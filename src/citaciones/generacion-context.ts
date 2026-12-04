import { CITACIONES_LOGO_SRC } from "@/lib/citaciones-branding";

import type { ConfigKey } from "./configuracion-schemas";
import type { DatosGeneralesGeneracion, DestinatarioGeneracion } from "./generacion-schemas";
import type { PlantillaRenderContext } from "./plantilla-render";

const listaMaterias = new Intl.ListFormat("es");

export function formatearMaterias(fila: Pick<DestinatarioGeneracion, "materia" | "materias">): string {
  return fila.materias?.length
    ? listaMaterias.format(fila.materias)
    : fila.materia?.trim() ?? "";
}

export function buildRenderContextGeneral(
  datos: DatosGeneralesGeneracion,
  configuracion: Record<ConfigKey, string>,
  fondoCitacion?: string,
): PlantillaRenderContext {
  return {
    institucion_nombre:
      configuracion["institucion.nombre"] || "Institución educativa",
    institucion_ciudad: configuracion["institucion.ciudad"] || "",
    institucion_datos: configuracion["institucion.datos"] || "",
    fecha_emision: datos.fechaEmision,
    fecha_reunion: datos.fechaReunion,
    hora_reunion: datos.horaReunion,
    lugar_reunion: datos.lugarReunion ?? "",
    tema_rendimiento: datos.temaRendimiento ? "1" : "",
    tema_comportamiento: datos.temaComportamiento ? "1" : "",
    tema_otros: datos.temaOtros ? "1" : "",
    texto_otros: datos.textoOtros ?? "",
    fondo_citacion: fondoCitacion ?? CITACIONES_LOGO_SRC,
    logo_institucion:
      configuracion["institucion.logo_url"]?.trim() || CITACIONES_LOGO_SRC,
    citacion_titulo: configuracion["citacion.titulo"] || "CITACIÓN AULA ABIERTA",
    texto_cierre:
      configuracion["citacion.texto_cierre"] ||
      "ATTE. DIRECCIÓN Y MAESTRA DE ÁREA",
  };
}

export function buildRenderContextDestinatario(
  fila: DestinatarioGeneracion,
): PlantillaRenderContext {
  const materia = formatearMaterias(fila);
  const multiples = (fila.materias?.length ?? 0) > 1;
  const asignatura = multiples ? "las asignaturas" : "la asignatura";
  const parrafoInvitacion = materia
    ? `En el marco de ${asignatura} ${materia}, se cita a reunión de aula abierta.`
    : "Se cita a reunión de aula abierta en el siguiente curso o grupo.";
  return {
    nombre: fila.nombre,
    referencia: fila.referencia,
    materia,
    ...(multiples ? { materias_multiples: true } : {}),
    parrafo_invitacion: parrafoInvitacion,
  };
}

export function datosGeneralesFromJson(json: string): DatosGeneralesGeneracion {
  const parsed = JSON.parse(json) as DatosGeneralesGeneracion;
  return parsed;
}
