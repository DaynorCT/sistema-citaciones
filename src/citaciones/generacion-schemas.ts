import { z } from "zod";

const fechaSchema = z
  .string()
  .trim()
  .min(4, "fecha_requerida")
  .max(32);

const horaSchema = z.string().trim().min(1).max(16);

export const datosGeneralesGeneracionSchema = z.object({
  fechaEmision: fechaSchema,
  fechaReunion: fechaSchema,
  horaReunion: horaSchema,
  lugarReunion: z.string().trim().max(200).optional(),
  temaRendimiento: z.boolean().optional().default(false),
  temaComportamiento: z.boolean().optional().default(false),
  temaOtros: z.boolean().optional().default(false),
  textoOtros: z.string().trim().max(500).optional(),
});

const materiaSchema = z.string().trim().max(120);

export const destinatarioGeneracionSchema = z.object({
  nombre: z.string().trim().min(1).max(200),
  referencia: z.string().trim().min(1).max(120),
  materia: materiaSchema.optional(),
  materias: z.array(materiaSchema.min(1)).min(2).optional(),
});

export type DestinatarioGeneracion = z.infer<typeof destinatarioGeneracionSchema>;

export const actualizarEstadoGeneracionSchema = z
  .object({ estado: z.enum(["ACTIVO", "INACTIVO"]) })
  .strict();

export const actualizarDatosGeneralesGeneracionSchema = z
  .object({
    fechaEmision: fechaSchema.optional(),
    fechaReunion: fechaSchema.optional(),
    horaReunion: horaSchema.optional(),
    lugarReunion: z.string().trim().max(200).optional(),
    temaRendimiento: z.boolean().optional(),
    temaComportamiento: z.boolean().optional(),
    temaOtros: z.boolean().optional(),
    textoOtros: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine((datos) => Object.keys(datos).length > 0, {
    message: "datos_generales_requeridos",
  });

export const crearGeneracionSchema = z.object({
  nombre: z.string().trim().min(1).max(160),
  plantillaId: z.string().trim().min(1),
  datosGenerales: datosGeneralesGeneracionSchema,
  destinatarios: z
    .array(destinatarioGeneracionSchema)
    .min(1, "destinatarios_requeridos")
    .max(5_000),
});

export type CrearGeneracionInput = z.infer<typeof crearGeneracionSchema>;
export type DatosGeneralesGeneracion = z.infer<
  typeof datosGeneralesGeneracionSchema
>;
export type ActualizarDatosGeneralesGeneracionInput = z.input<
  typeof actualizarDatosGeneralesGeneracionSchema
>;
