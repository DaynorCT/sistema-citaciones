import { EstadoRegistro, type Plantilla } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import type {
  ActualizarPlantillaInput,
  ContenidoPlantillaInput,
  CrearPlantillaInput,
} from "./plantilla-schemas";

import { mergePdfEnProyectoGrapes } from "./plantilla-pdf-meta";
import {
  AULA_ABIERTA_CSS,
  AULA_ABIERTA_HTML,
  AULA_ABIERTA_VARIABLES,
  PDF_MOTOR_AULA_ABIERTA,
  proyectoGrapesAulaAbierta,
} from "./plantilla-aula-abierta-kit";

const PLANTILLA_VACIA = {
  proyectoGrapes: "{}",
  html: "",
  css: "",
};

export class PlantillaService {
  async list(options: { limit: number; offset: number; estado?: EstadoRegistro }) {
    const where = {
      ...(options.estado !== undefined ? { estado: options.estado } : {}),
    };

    const rows = await prisma.plantilla.findMany({
      where,
      orderBy: { actualizadoEn: "desc" },
      take: options.limit,
      skip: options.offset,
      include: {
        usuarioCreacion: { select: { nombre: true } },
        usuarioModificacion: { select: { nombre: true } },
        _count: { select: { generaciones: true } },
      },
    });

    if (rows.length === 0) return [];

    const versions = await prisma.plantillaVersion.findMany({
      where: {
        OR: rows.map((p) => ({
          plantillaId: p.id,
          numeroVersion: p.versionActual,
        })),
      },
      include: { _count: { select: { variables: true } } },
    });
    const versionPorPlantilla = new Map(
      versions.map((v) => [v.plantillaId, v]),
    );

    return rows.map((row) => ({
      plantilla: row,
      tieneGeneraciones: row._count.generaciones > 0,
      versionActual: versionPorPlantilla.get(row.id) ?? null,
    }));
  }

  async get(id: string) {
    const row = await prisma.plantilla.findFirst({
      where: { id },
      include: {
        usuarioCreacion: { select: { nombre: true } },
        usuarioModificacion: { select: { nombre: true } },
        _count: { select: { generaciones: true } },
      },
    });
    if (!row) return null;
    return {
      plantilla: row,
      tieneGeneraciones: row._count.generaciones > 0,
    };
  }

  async getWithVersionActual(id: string) {
    const summary = await this.get(id);
    if (!summary) return null;

    const version = await prisma.plantillaVersion.findFirst({
      where: {
        plantillaId: id,
        numeroVersion: summary.plantilla.versionActual,
      },
      include: { variables: true },
    });
    if (!version) return null;

    return {
      plantilla: summary.plantilla,
      version,
      tieneGeneraciones: summary.tieneGeneraciones,
    };
  }

  async updateContenidoVersion(
    id: string,
    input: ContenidoPlantillaInput,
    usuarioId: string,
  ): Promise<Plantilla | null> {
    const detail = await this.getWithVersionActual(id);
    if (!detail) return null;

    const { version } = detail;
    const html = input.html ?? version.html;
    const css = input.css ?? version.css;
    const proyectoGrapes = input.proyectoGrapes ?? version.proyectoGrapes;

    const unchanged =
      html === version.html &&
      css === version.css &&
      proyectoGrapes.trim() === version.proyectoGrapes.trim();

    if (unchanged) return detail.plantilla;

    const nextVersion = detail.plantilla.versionActual + 1;

    return prisma.$transaction(async (tx) => {
      const created = await tx.plantillaVersion.create({
        data: {
          plantillaId: id,
          numeroVersion: nextVersion,
          html,
          css,
          proyectoGrapes,
          usuarioCreacionId: usuarioId,
        },
      });

      if (version.variables.length > 0) {
        await tx.plantillaVariable.createMany({
          data: version.variables.map((variable) => ({
            plantillaVersionId: created.id,
            nombreInterno: variable.nombreInterno,
            etiqueta: variable.etiqueta,
            tipo: variable.tipo,
            descripcion: variable.descripcion,
            obligatorio: variable.obligatorio,
            valorPredeterminado: variable.valorPredeterminado,
            alcance: variable.alcance,
            opcionesJson: variable.opcionesJson,
            orden: variable.orden,
          })),
        });
      }

      return tx.plantilla.update({
        where: { id },
        data: { versionActual: nextVersion, usuarioModificacionId: usuarioId },
      });
    });
  }

  async create(input: CrearPlantillaInput, usuarioId: string): Promise<Plantilla> {
    const motor = input.motorPdf ?? PDF_MOTOR_AULA_ABIERTA;
    const usaAulaAbierta = motor === PDF_MOTOR_AULA_ABIERTA;

    let proyectoGrapes = proyectoGrapesAulaAbierta();
    if (usaAulaAbierta && input.contenidoInicial?.pdf) {
      const pdf = input.contenidoInicial.pdf;
      proyectoGrapes = mergePdfEnProyectoGrapes(proyectoGrapes, {
        citacion_titulo: pdf.citacion_titulo,
        texto_cierre: pdf.texto_cierre,
        etiqueta_nombre: pdf.etiqueta_nombre,
        etiqueta_curso: pdf.etiqueta_curso,
        texto_invitacion: pdf.texto_invitacion,
        texto_fin_sin_temas: pdf.texto_fin_sin_temas,
        texto_fin_con_temas: pdf.texto_fin_con_temas,
        simbolo_tema: pdf.simbolo_tema,
        etiqueta_tema_rendimiento: pdf.etiqueta_tema_rendimiento,
        etiqueta_tema_comportamiento: pdf.etiqueta_tema_comportamiento,
        etiqueta_tema_otros: pdf.etiqueta_tema_otros,
      });
    }

    return prisma.$transaction(async (tx) => {
      const plantilla = await tx.plantilla.create({
        data: {
          nombre: input.nombre,
          descripcion: input.descripcion ?? null,
          citacionesPorPagina: input.citacionesPorPagina ?? 1,
          tamanoPagina: input.tamanoPagina ?? "A4",
          orientacion: input.orientacion ?? "vertical",
          versionActual: 0,
          usuarioCreacionId: usuarioId,
        },
      });

      const version = await tx.plantillaVersion.create({
        data: {
          plantillaId: plantilla.id,
          numeroVersion: 1,
          usuarioCreacionId: usuarioId,
          ...(usaAulaAbierta
            ? {
                proyectoGrapes,
                html: AULA_ABIERTA_HTML,
                css: AULA_ABIERTA_CSS,
              }
            : PLANTILLA_VACIA),
        },
      });

      if (usaAulaAbierta) {
        await tx.plantillaVariable.createMany({
          data: AULA_ABIERTA_VARIABLES.map((v) => ({
            plantillaVersionId: version.id,
            ...v,
            descripcion: v.descripcion ?? null,
          })),
        });
      }

      return tx.plantilla.update({
        where: { id: plantilla.id },
        data: { versionActual: 1, usuarioModificacionId: usuarioId },
      });
    });
  }

  async update(
    id: string,
    input: ActualizarPlantillaInput,
    usuarioId: string,
  ): Promise<Plantilla | null> {
    const existing = await prisma.plantilla.findFirst({
      where: { id },
    });
    if (!existing) return null;

    return prisma.plantilla.update({
      where: { id },
      data: {
        ...(input.nombre !== undefined ? { nombre: input.nombre } : {}),
        ...(input.descripcion !== undefined
          ? { descripcion: input.descripcion }
          : {}),
        ...(input.estado !== undefined ? { estado: input.estado } : {}),
        usuarioModificacionId: usuarioId,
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

  async softDelete(id: string, usuarioId: string): Promise<void> {
    await prisma.plantilla.updateMany({
      where: { id, estado: EstadoRegistro.ACTIVO },
      data: {
        estado: EstadoRegistro.INACTIVO,
        usuarioModificacionId: usuarioId,
      },
    });
  }

  async duplicate(id: string, usuarioId: string): Promise<Plantilla | null> {
    const source = await prisma.plantilla.findFirst({
      where: { id },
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
          estado: EstadoRegistro.INACTIVO,
          usuarioCreacionId: usuarioId,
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
          usuarioCreacionId: usuarioId,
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

  async countActive(filters: { estado?: EstadoRegistro }) {
    return prisma.plantilla.count({
      where: {
        ...(filters.estado !== undefined ? { estado: filters.estado } : {}),
      },
    });
  }
}
