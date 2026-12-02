import { EstadoRegistro } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import {
  AULA_ABIERTA_CSS,
  AULA_ABIERTA_HTML,
  AULA_ABIERTA_VARIABLES,
  PLANTILLA_AULA_ABIERTA_PDF,
  proyectoGrapesAulaAbierta,
} from "./plantilla-aula-abierta-kit";

export const PLANTILLA_AULA_ABIERTA_NOMBRE = "Citación aula abierta";

export { PLANTILLA_AULA_ABIERTA_PDF };

const PROYECTO_GRAPES = proyectoGrapesAulaAbierta();
const HTML = AULA_ABIERTA_HTML;
const CSS = AULA_ABIERTA_CSS;
const VARIABLES = AULA_ABIERTA_VARIABLES;

export async function ensurePlantillaAulaAbierta(): Promise<
  "created" | "updated" | "unchanged"
> {
  const creator = await prisma.usuario.findFirstOrThrow();
  const existing = await prisma.plantilla.findFirst({
    where: { nombre: PLANTILLA_AULA_ABIERTA_NOMBRE },
  });

  if (!existing) {
    await prisma.$transaction(async (tx) => {
      const plantilla = await tx.plantilla.create({
        data: {
          nombre: PLANTILLA_AULA_ABIERTA_NOMBRE,
          descripcion:
            "Aula abierta (RENDIMIENTO / COMPORTAMIENTO / OTROS). Formato PDF con troquel y logo.",
          estado: EstadoRegistro.ACTIVO,
          usuarioCreacionId: creator.id,
          citacionesPorPagina: 1,
          tamanoPagina: "A4",
          orientacion: "vertical",
          versionActual: 1,
        },
      });

      const version = await tx.plantillaVersion.create({
        data: {
          plantillaId: plantilla.id,
          numeroVersion: 1,
          usuarioCreacionId: creator.id,
          proyectoGrapes: PROYECTO_GRAPES,
          html: HTML,
          css: CSS,
        },
      });

      await tx.plantillaVariable.createMany({
        data: VARIABLES.map((v) => ({
          plantillaVersionId: version.id,
          ...v,
          descripcion: v.descripcion ?? null,
        })),
      });
    });
    return "created";
  }

  const version = await prisma.plantillaVersion.findFirst({
    where: {
      plantillaId: existing.id,
      numeroVersion: existing.versionActual,
    },
  });

  if (!version) {
    await prisma.$transaction(async (tx) => {
      const v = await tx.plantillaVersion.create({
        data: {
          plantillaId: existing.id,
          numeroVersion: existing.versionActual || 1,
          usuarioCreacionId: creator.id,
          proyectoGrapes: PROYECTO_GRAPES,
          html: HTML,
          css: CSS,
        },
      });
      await tx.plantillaVariable.deleteMany({
        where: { plantillaVersionId: v.id },
      });
      await tx.plantillaVariable.createMany({
        data: VARIABLES.map((variable) => ({
          plantillaVersionId: v.id,
          ...variable,
          descripcion: variable.descripcion ?? null,
        })),
      });
    });
    return "updated";
  }

  if (
    version.html.trim() === HTML &&
    version.css.trim() === CSS &&
    version.proyectoGrapes.trim() === PROYECTO_GRAPES
  ) {
    return "unchanged";
  }

  const nextVersion = existing.versionActual + 1;
  await prisma.$transaction(async (tx) => {
    const v = await tx.plantillaVersion.create({
      data: {
        plantillaId: existing.id,
        numeroVersion: nextVersion,
        usuarioCreacionId: creator.id,
        proyectoGrapes: PROYECTO_GRAPES,
        html: HTML,
        css: CSS,
      },
    });
    await tx.plantillaVariable.createMany({
      data: VARIABLES.map((variable) => ({
        plantillaVersionId: v.id,
        ...variable,
        descripcion: variable.descripcion ?? null,
      })),
    });
    await tx.plantilla.update({
      where: { id: existing.id },
      data: {
        versionActual: nextVersion,
        estado: EstadoRegistro.ACTIVO,
        usuarioModificacionId: creator.id,
      },
    });
  });

  return "updated";
}