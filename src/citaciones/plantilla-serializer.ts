import type { Plantilla } from "@prisma/client";

export interface PlantillaDto {
  id: string;
  nombre: string;
  descripcion: string | null;
  activa: boolean;
  citacionesPorPagina: number;
  tamanoPagina: string;
  orientacion: string;
  versionActual: number;
  creadoEn: string;
  actualizadoEn: string;
  tieneGeneraciones: boolean;
}

export function serializePlantilla(
  row: Plantilla,
  tieneGeneraciones: boolean,
): PlantillaDto {
  return {
    id: row.id,
    nombre: row.nombre,
    descripcion: row.descripcion,
    activa: row.activa,
    citacionesPorPagina: row.citacionesPorPagina,
    tamanoPagina: row.tamanoPagina,
    orientacion: row.orientacion,
    versionActual: row.versionActual,
    creadoEn: row.creadoEn.toISOString(),
    actualizadoEn: row.actualizadoEn.toISOString(),
    tieneGeneraciones,
  };
}
