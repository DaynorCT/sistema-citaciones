import { z } from "zod";

export const TAMANOS_PAGINA = ["A4", "carta"] as const;
export const ORIENTACIONES = ["vertical", "horizontal"] as const;

export const crearPlantillaSchema = z.object({
  nombre: z.string().trim().min(1).max(200),
  descripcion: z.string().trim().max(2000).optional(),
  citacionesPorPagina: z.number().int().min(1).max(20).optional(),
  tamanoPagina: z.enum(TAMANOS_PAGINA).optional(),
  orientacion: z.enum(ORIENTACIONES).optional(),
});

export const actualizarPlantillaSchema = z
  .object({
    nombre: z.string().trim().min(1).max(200).optional(),
    descripcion: z.union([z.string().trim().max(2000), z.null()]).optional(),
    activa: z.boolean().optional(),
    citacionesPorPagina: z.number().int().min(1).max(20).optional(),
    tamanoPagina: z.enum(TAMANOS_PAGINA).optional(),
    orientacion: z.enum(ORIENTACIONES).optional(),
  })
  .refine(
    (body) => Object.keys(body).length > 0,
    { message: "empty_patch" },
  );

export type CrearPlantillaInput = z.infer<typeof crearPlantillaSchema>;
export type ActualizarPlantillaInput = z.infer<typeof actualizarPlantillaSchema>;
