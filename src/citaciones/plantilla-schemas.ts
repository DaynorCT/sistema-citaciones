import { z } from "zod";

import { PDF_MOTOR_AULA_ABIERTA } from "./plantilla-aula-abierta-kit";

export const TAMANOS_PAGINA = ["A4", "carta"] as const;
export const ORIENTACIONES = ["vertical", "horizontal"] as const;
export const PDF_MOTORES = [PDF_MOTOR_AULA_ABIERTA] as const;
export const ESTADOS_REGISTRO = ["ACTIVO", "INACTIVO"] as const;

const contenidoPlantillaSchema = z.object({
  html: z.string().max(500_000).optional(),
  css: z.string().max(200_000).optional(),
  proyectoGrapes: z.string().max(50_000).optional(),
  pdf: z
    .object({
      citacion_titulo: z.string().max(500).optional(),
      texto_cierre: z.string().max(500).optional(),
      etiqueta_nombre: z.string().max(200).optional(),
      etiqueta_curso: z.string().max(200).optional(),
      texto_invitacion: z.string().max(3000).optional(),
      texto_fin_sin_temas: z.string().max(100).optional(),
      texto_fin_con_temas: z.string().max(200).optional(),
      simbolo_tema: z.string().max(10).optional(),
      etiqueta_tema_rendimiento: z.string().max(200).optional(),
      etiqueta_tema_comportamiento: z.string().max(200).optional(),
      etiqueta_tema_otros: z.string().max(200).optional(),
    })
    .optional(),
});

export const crearPlantillaSchema = z.object({
  nombre: z.string().trim().min(1).max(200),
  descripcion: z.string().trim().max(2000).optional(),
  citacionesPorPagina: z.number().int().min(1).max(20).optional(),
  tamanoPagina: z.enum(TAMANOS_PAGINA).optional(),
  orientacion: z.enum(ORIENTACIONES).optional(),
  motorPdf: z.enum(PDF_MOTORES).optional(),
  contenidoInicial: contenidoPlantillaSchema.optional(),
});

export const actualizarPlantillaSchema = z
  .object({
    nombre: z.string().trim().min(1).max(200).optional(),
    descripcion: z.union([z.string().trim().max(2000), z.null()]).optional(),
    estado: z.enum(ESTADOS_REGISTRO).optional(),
    citacionesPorPagina: z.number().int().min(1).max(20).optional(),
    tamanoPagina: z.enum(TAMANOS_PAGINA).optional(),
    orientacion: z.enum(ORIENTACIONES).optional(),
    contenido: contenidoPlantillaSchema.optional(),
  })
  .refine(
    (body) => Object.keys(body).length > 0,
    { message: "empty_patch" },
  );

export type ContenidoPlantillaInput = z.infer<typeof contenidoPlantillaSchema>;

export type CrearPlantillaInput = z.infer<typeof crearPlantillaSchema>;
export type ActualizarPlantillaInput = z.infer<typeof actualizarPlantillaSchema>;
