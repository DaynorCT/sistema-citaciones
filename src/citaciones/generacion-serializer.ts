import type { Generacion, Plantilla } from "@prisma/client";

export interface GeneracionDto {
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
  usuarioCreacionNombre: string;
  usuarioModificacionNombre: string | null;
  datosGenerales?: unknown;
  plantilla: {
    nombre: string;
  };
  plantillaVersion: {
    numeroVersion: number;
  };
}

export function serializeGeneracion(row: {
  id: string;
  nombre: string;
  plantillaId: string;
  plantillaVersionId: string;
  cantidadEstudiantes: number;
  creadoEn: Date;
  estado: "ACTIVO" | "INACTIVO";
  usuarioCreacionId: string;
  usuarioModificacionId: string | null;
  actualizadoEn: Date;
  usuarioCreacion: { nombre: string };
  usuarioModificacion: { nombre: string } | null;
  plantilla: { nombre: string };
  plantillaVersion: { numeroVersion: number };
}): GeneracionDto {
  return {
    id: row.id,
    nombre: row.nombre,
    plantillaId: row.plantillaId,
    plantillaVersionId: row.plantillaVersionId,
    cantidadEstudiantes: row.cantidadEstudiantes,
    creadoEn: row.creadoEn.toISOString(),
    estado: row.estado,
    usuarioCreacionId: row.usuarioCreacionId,
    usuarioModificacionId: row.usuarioModificacionId,
    actualizadoEn: row.actualizadoEn.toISOString(),
    usuarioCreacionNombre: row.usuarioCreacion.nombre,
    usuarioModificacionNombre: row.usuarioModificacion?.nombre ?? null,
    plantilla: { nombre: row.plantilla.nombre },
    plantillaVersion: { numeroVersion: row.plantillaVersion.numeroVersion },
  };
}

export function serializeGeneracionDetalle(
  row: Generacion & {
    plantilla: Plantilla;
    plantillaVersion: { numeroVersion: number };
    usuarioCreacion: { nombre: string };
    usuarioModificacion: { nombre: string } | null;
  },
) {
  return {
    ...serializeGeneracion(row),
    datosGenerales: JSON.parse(row.datosGeneralesJson) as unknown,
  };
}
