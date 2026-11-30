import type { Plantilla } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import type {
  ActualizarPlantillaInput,
  CrearPlantillaInput,
} from "./plantilla-schemas";

const PLANTILLA_VACIA = {
  proyectoGrapes: "{}",
  html: "",
  css: "",
};

export class PlantillaService {
  async list(options: { limit: number; offset: number; activa?: boolean }) {
    const where = {
      eliminadaEn: null,
      ...(options.activa !== undefined ? { activa: options.activa } : {}),
    };

    const rows = await prisma.plantilla.findMany({
      where,
      orderBy: { actualizadoEn: "desc" },
      take: options.limit,
      skip: options.offset,
      include: {
        _count: { select: { generaciones: true } },
      },
    });

    return rows.map((row) => ({
      plantilla: row,
      tieneGeneraciones: row._count.generaciones > 0,
    }));
  }

  async get(id: string) {
    const row = await prisma.plantilla.findFirst({
      where: { id, eliminadaEn: null },
      include: {
        _count: { select: { generaciones: true } },
      },
    });
    if (!row) return null;
    return {
      plantilla: row,
      tieneGeneraciones: row._count.generaciones > 0,
    };
  }

  async create(input: CrearPlantillaInput): Promise<Plantilla> {
    return prisma.$transaction(async (tx) => {
      const plantilla = await tx.plantilla.create({
        data: {
          nombre: input.nombre,
          descripcion: input.descripcion ?? null,
          citacionesPorPagina: input.citacionesPorPagina ?? 1,
          tamanoPagina: input.tamanoPagina ?? "A4",
          orientacion: input.orientacion ?? "vertical",
          versionActual: 0,
        },
      });

      await tx.plantillaVersion.create({
        data: {
          plantillaId: plantilla.id,
          numeroVersion: 1,
          ...PLANTILLA_VACIA,
        },
      });

      return tx.plantilla.update({
        where: { id: plantilla.id },
        data: { versionActual: 1 },
      });
    });
  }

  async update(
    id: string,
    input: ActualizarPlantillaInput,
  ): Promise<Plantilla | null> {
    const existing = await prisma.plantilla.findFirst({
      where: { id, eliminadaEn: null },
    });
    if (!existing) return null;

    return prisma.plantilla.update({
      where: { id },
      data: {
        ...(input.nombre !== undefined ? { nombre: input.nombre } : {}),
        ...(input.descripcion !== undefined
          ? { descripcion: input.descripcion }
          : {}),
        ...(input.activa !== undefined ? { activa: input.activa } : {}),
        ...(input.citacionesPorPagina !== undefined
          ? { citacionesPorPagina: input.citacionesPorPagina }
          : {}),
        ...(input.tamanoPagina !== undefined
          ? { tamanoPagina: input.tamanoPagina }
          : {}),
        ...(input.orientacion !== undefined
          ? { orientacion: input.orientacion }
          : {}),
      },
    });
  }

  async softDelete(id: string): Promise<void> {
    const existing = await prisma.plantilla.findFirst({
      where: { id, eliminadaEn: null },
      include: { _count: { select: { generaciones: true } } },
    });
    if (!existing) return;

    if (existing._count.generaciones > 0) {
      await prisma.plantilla.update({
        where: { id },
        data: { eliminadaEn: new Date(), activa: false },
      });
      return;
    }

    await prisma.$transaction([
      prisma.plantillaVariable.deleteMany({
        where: {
          version: { plantillaId: id },
        },
      }),
      prisma.plantillaVersion.deleteMany({ where: { plantillaId: id } }),
      prisma.plantilla.delete({ where: { id } }),
    ]);
  }

  async duplicate(id: string): Promise<Plantilla | null> {
    const source = await prisma.plantilla.findFirst({
      where: { id, eliminadaEn: null },
    });
    if (!source) return null;

    const latest = await prisma.plantillaVersion.findFirst({
      where: {
        plantillaId: id,
        numeroVersion: source.versionActual,
      },
      include: { variables: true },
    });
    if (!latest) return null;

    return prisma.$transaction(async (tx) => {
      const copy = await tx.plantilla.create({
        data: {
          nombre: `${source.nombre} (copia)`,
          descripcion: source.descripcion,
          activa: false,
          citacionesPorPagina: source.citacionesPorPagina,
          tamanoPagina: source.tamanoPagina,
          orientacion: source.orientacion,
          versionActual: 1,
        },
      });

      const version = await tx.plantillaVersion.create({
        data: {
          plantillaId: copy.id,
          numeroVersion: 1,
          proyectoGrapes: latest.proyectoGrapes,
          html: latest.html,
          css: latest.css,
        },
      });

      if (latest.variables.length > 0) {
        await tx.plantillaVariable.createMany({
          data: latest.variables.map((v) => ({
            plantillaVersionId: version.id,
            nombreInterno: v.nombreInterno,
            etiqueta: v.etiqueta,
            tipo: v.tipo,
            descripcion: v.descripcion,
            obligatorio: v.obligatorio,
            valorPredeterminado: v.valorPredeterminado,
            alcance: v.alcance,
            opcionesJson: v.opcionesJson,
            orden: v.orden,
          })),
        });
      }

      return copy;
    });
  }

  async countActive(filters: { activa?: boolean }) {
    return prisma.plantilla.count({
      where: {
        eliminadaEn: null,
        ...(filters.activa !== undefined ? { activa: filters.activa } : {}),
      },
    });
  }
}
