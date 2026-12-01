import type { Generacion, Plantilla } from "@prisma/client";

export interface GeneracionDto {
  id: string;
  nombre: string;
  plantillaId: string;
  plantillaVersionId: string;
  cantidadEstudiantes: number;
  creadoEn: string;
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
    plantilla: { nombre: row.plantilla.nombre },
    plantillaVersion: { numeroVersion: row.plantillaVersion.numeroVersion },
  };
}

export function serializeGeneracionDetalle(
  row: Generacion & {
    plantilla: Plantilla;
    plantillaVersion: { numeroVersion: number };
  },
) {
  return {
    ...serializeGeneracion(row),
    datosGenerales: JSON.parse(row.datosGeneralesJson) as unknown,
  };
}
