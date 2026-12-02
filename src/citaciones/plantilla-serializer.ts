import { EstadoRegistro, type Plantilla, type PlantillaVariable, type PlantillaVersion } from "@prisma/client";

import { motorPdfDesdeProyecto } from "./plantilla-pdf-motores";
import { pdfCamposDesdePlantilla } from "./plantilla-pdf-meta";

export interface PlantillaDto {
  id: string;
  nombre: string;
  descripcion: string | null;
  estado: EstadoRegistro;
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

function resumirTexto(valor: string, max = 72): string {
  const t = valor.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export function serializePlantilla(
  row: Plantilla & {
    usuarioCreacion: { nombre: string };
    usuarioModificacion: { nombre: string } | null;
  },
  tieneGeneraciones: boolean,
  versionActual?: Pick<PlantillaVersion, "proyectoGrapes"> & {
    _count?: { variables: number };
  } | null,
): PlantillaDto {
  const proyectoGrapes = versionActual?.proyectoGrapes ?? "{}";
  const pdf = pdfCamposDesdePlantilla(proyectoGrapes);
  return {
    id: row.id,
    nombre: row.nombre,
    descripcion: row.descripcion,
    citacionesPorPagina: row.citacionesPorPagina,
    tamanoPagina: row.tamanoPagina,
    orientacion: row.orientacion,
    versionActual: row.versionActual,
    estado: row.estado,
    usuarioCreacionId: row.usuarioCreacionId,
    usuarioCreacionNombre: row.usuarioCreacion.nombre,
    fechaCreacion: row.creadoEn.toISOString(),
    usuarioModificacionId: row.usuarioModificacionId,
    usuarioModificacionNombre: row.usuarioModificacion?.nombre ?? null,
    fechaModificacion: row.actualizadoEn.toISOString(),
    tieneGeneraciones,
    motorPdf: motorPdfDesdeProyecto(proyectoGrapes),
    citacionTitulo: pdf.citacion_titulo ?? "—",
    cantidadVariables: versionActual?._count?.variables ?? 0,
    pdfEtiquetaNombre: pdf.etiqueta_nombre ?? "Estudiante:",
    pdfEtiquetaCurso: pdf.etiqueta_curso ?? "Curso:",
    pdfTextoCierre: pdf.texto_cierre ?? "—",
    pdfSimboloTema: pdf.simbolo_tema ?? "×",
    pdfInvitacionResumen: resumirTexto(
      String(pdf.texto_invitacion ?? "").replace(/\*\*/g, ""),
    ),
    pdfEtiquetaTemaRendimiento: pdf.etiqueta_tema_rendimiento ?? "RENDIMIENTO",
    pdfEtiquetaTemaComportamiento:
      pdf.etiqueta_tema_comportamiento ?? "COMPORTAMIENTO",
    pdfEtiquetaTemaOtros: pdf.etiqueta_tema_otros ?? "OTROS",
  };
}

export interface PlantillaVariableDto {
  id: string;
  nombreInterno: string;
  etiqueta: string;
  tipo: string;
  descripcion: string | null;
  obligatorio: boolean;
  alcance: string;
  orden: number;
}

export interface PlantillaVersionDto {
  numeroVersion: number;
  html: string;
  css: string;
  proyectoGrapes: string;
  variables: PlantillaVariableDto[];
}

export interface PlantillaDetalleDto extends PlantillaDto {
  version: PlantillaVersionDto;
}

function serializePlantillaVariable(row: PlantillaVariable): PlantillaVariableDto {
  return {
    id: row.id,
    nombreInterno: row.nombreInterno,
    etiqueta: row.etiqueta,
    tipo: row.tipo,
    descripcion: row.descripcion,
    obligatorio: row.obligatorio,
    alcance: row.alcance,
    orden: row.orden,
  };
}

export function serializePlantillaVersion(
  version: PlantillaVersion & { variables: PlantillaVariable[] },
): PlantillaVersionDto {
  return {
    numeroVersion: version.numeroVersion,
    html: version.html,
    css: version.css,
    proyectoGrapes: version.proyectoGrapes,
    variables: [...version.variables]
      .sort((a, b) => a.orden - b.orden)
      .map(serializePlantillaVariable),
  };
}

export function serializePlantillaDetalle(
  plantilla: Plantilla,
  version: PlantillaVersion & { variables: PlantillaVariable[] },
  tieneGeneraciones: boolean,
): PlantillaDetalleDto {
  return {
    ...serializePlantilla(
      plantilla as Plantilla & {
        usuarioCreacion: { nombre: string };
        usuarioModificacion: { nombre: string } | null;
      },
      tieneGeneraciones,
      {
      proyectoGrapes: version.proyectoGrapes,
      _count: { variables: version.variables.length },
      },
    ),
    version: serializePlantillaVersion(version),
  };
}
