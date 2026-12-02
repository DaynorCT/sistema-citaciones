import { EstadoRegistro, type Generacion } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import { ConfiguracionService } from "./configuracion-service";
import {
  buildRenderContextDestinatario,
  buildRenderContextGeneral,
  datosGeneralesFromJson,
} from "./generacion-context";
import type {
  ActualizarDatosGeneralesGeneracionInput,
  CrearGeneracionInput,
} from "./generacion-schemas";
import { renderGeneracionPdfBuffer } from "./citacion-pdfmake";
import { resolveFondoCitacionDataUri } from "./citacion-fondo";
import { motorPdfDesdeProyecto } from "./plantilla-pdf-motores";
import { contextoPdfDesdePlantilla } from "./plantilla-pdf-meta";
import type { PlantillaRenderContext } from "./plantilla-render";

const configuracion = new ConfiguracionService();

export class GeneracionService {
  async list(options: { limit: number; offset: number; estado: EstadoRegistro }) {
    const rows = await prisma.generacion.findMany({
      where: { estado: options.estado },
      orderBy: { creadoEn: "desc"},
      take: options.limit,
      skip: options.offset,
      include: {
        plantilla: { select: { nombre: true } },
        plantillaVersion: { select: { numeroVersion: true } },
        usuarioCreacion: { select: { nombre: true } },
        usuarioModificacion: { select: { nombre: true } },
      },
    });
    return rows;
  }

  async get(id: string) {
    return prisma.generacion.findUnique({
      where: { id },
      include: {
        plantilla: true,
        plantillaVersion: true,
        usuarioCreacion: { select: { nombre: true } },
        usuarioModificacion: { select: { nombre: true } },
        destinatarios: { where: { estado: EstadoRegistro.ACTIVO }, orderBy: { orden: "asc" } },
      },
    });
  }

  async create(
    usuarioId: string,
    input: CrearGeneracionInput,
  ): Promise<Generacion> {
    const plantilla = await prisma.plantilla.findFirst({
      where: { id: input.plantillaId, estado: EstadoRegistro.ACTIVO },
    });
    if (!plantilla) {
      throw new Error("plantilla_no_disponible");
    }

    const version = await prisma.plantillaVersion.findFirst({
      where: {
        plantillaId: plantilla.id,
        numeroVersion: plantilla.versionActual,
      },
    });
    if (!version) {
      throw new Error("plantilla_sin_version");
    }

    return prisma.$transaction(async (tx) => {
      const generacion = await tx.generacion.create({
        data: {
          nombre: input.nombre,
          plantillaId: plantilla.id,
          plantillaVersionId: version.id,
          usuarioId,
          usuarioCreacionId: usuarioId,
          cantidadEstudiantes: input.destinatarios.length,
          datosGeneralesJson: JSON.stringify(input.datosGenerales),
        },
      });

      await tx.generacionDestinatario.createMany({
        data: input.destinatarios.map((dest, index) => ({
          generacionId: generacion.id,
          orden: index + 1,
          usuarioCreacionId: usuarioId,
          datosJson: JSON.stringify(dest),
        })),
      });

      return generacion;
    });
  }

  async updateStatus(
    id: string,
    usuarioId: string,
    estado: EstadoRegistro,
  ): Promise<Generacion | null> {
    const result = await prisma.generacion.updateMany({
      where: { id },
      data: { estado, usuarioModificacionId: usuarioId },
    });
    if (result.count === 0) return null;
    return prisma.generacion.findUnique({ where: { id } });
  }

  async updateDetails(
    id: string,
    usuarioId: string,
    datosGenerales: ActualizarDatosGeneralesGeneracionInput,
  ): Promise<Generacion | null> {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.generacion.findFirst({
        where: { id, estado: EstadoRegistro.ACTIVO },
        select: { id: true, datosGeneralesJson: true },
      });
      if (!existing) return null;

      const datosActuales = datosGeneralesFromJson(existing.datosGeneralesJson);
      const datosActualizados = { ...datosActuales, ...datosGenerales };
      if (!datosActualizados.temaOtros) datosActualizados.textoOtros = undefined;

      await tx.generacion.update({
        where: { id },
        data: {
          datosGeneralesJson: JSON.stringify(datosActualizados),
          usuarioModificacionId: usuarioId,
        },
      });

      await tx.generacionDestinatario.updateMany({
        where: { generacionId: id, estado: EstadoRegistro.ACTIVO },
        data: { usuarioModificacionId: usuarioId },
      });

      return tx.generacion.findUnique({ where: { id } });
    });
  }

  async collectPdfPageContexts(
    generacionId: string,
  ): Promise<PlantillaRenderContext[] | null> {
    const row = await this.get(generacionId);
    if (!row) return null;

    const config = await configuracion.getAll();
    const datosGenerales = datosGeneralesFromJson(row.datosGeneralesJson);
    const fondoCitacion = resolveFondoCitacionDataUri();
    const general = {
      ...buildRenderContextGeneral(datosGenerales, config, fondoCitacion),
      ...contextoPdfDesdePlantilla(row.plantillaVersion.proyectoGrapes),
    };

    return row.destinatarios.map((d) => {
      const data = JSON.parse(d.datosJson) as {
        nombre: string;
        referencia: string;
        materia?: string;
      };
      return { ...general, ...buildRenderContextDestinatario(data) };
    });
  }

  async renderDocumentoPdf(generacionId: string): Promise<Buffer | null> {
    const row = await this.get(generacionId);
    if (!row) return null;

    const pages = await this.collectPdfPageContexts(generacionId);
    if (!pages || pages.length === 0) return null;

    const motor = motorPdfDesdeProyecto(row.plantillaVersion.proyectoGrapes);
    return renderGeneracionPdfBuffer(pages, motor);
  }
}
