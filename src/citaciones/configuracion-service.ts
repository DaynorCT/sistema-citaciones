import { prisma } from "@/lib/prisma";

import { CITACIONES_LOGO_URL_DEFAULT } from "@/lib/citaciones-branding";

import { CONFIG_KEYS, type ConfigKey } from "./configuracion-schemas";

export class ConfiguracionService {
  async getAll(): Promise<Record<ConfigKey, string>> {
    const rows = await prisma.configuracion.findMany();
    const map = Object.fromEntries(rows.map((r) => [r.clave, r.valor])) as Record<
      string,
      string
    >;

    const result = {} as Record<ConfigKey, string>;
    for (const key of CONFIG_KEYS) {
      if (key === "institucion.logo_url") {
        result[key] = map[key] ?? CITACIONES_LOGO_URL_DEFAULT;
      } else {
        result[key] = map[key] ?? "";
      }
    }
    return result;
  }

  async upsertMany(values: Record<string, string>): Promise<Record<ConfigKey, string>> {
    await prisma.$transaction(
      Object.entries(values).map(([clave, valor]) =>
        prisma.configuracion.upsert({
          where: { clave },
          create: { clave, valor },
          update: { valor },
        }),
      ),
    );
    return this.getAll();
  }
}
