import { z } from "zod";

export const CONFIG_KEYS = [
  "institucion.nombre",
  "institucion.ciudad",
  "institucion.datos",
  "institucion.logo_url",
  "impresion.preferencias",
  "citacion.titulo",
  "citacion.texto_cierre",
] as const;

export type ConfigKey = (typeof CONFIG_KEYS)[number];

export const actualizarConfiguracionSchema = z
  .record(z.string(), z.string())
  .refine(
    (body) => Object.keys(body).length > 0,
    { message: "empty_patch" },
  )
  .refine(
    (body) =>
      Object.keys(body).every((k) =>
        (CONFIG_KEYS as readonly string[]).includes(k),
      ),
    { message: "unknown_keys" },
  );

export type ActualizarConfiguracionInput = z.infer<
  typeof actualizarConfiguracionSchema
>;
