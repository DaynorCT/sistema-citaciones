import { describe, expect, it } from "vitest";

import { actualizarConfiguracionSchema } from "@/citaciones/configuracion-schemas";

describe("configuracion-schemas", () => {
  it("acepta claves conocidas", () => {
    const parsed = actualizarConfiguracionSchema.safeParse({
      "institucion.nombre": "Escuela Ejemplo",
    });
    expect(parsed.success).toBe(true);
  });

  it("rechaza claves desconocidas", () => {
    const parsed = actualizarConfiguracionSchema.safeParse({
      "otra.clave": "x",
    });
    expect(parsed.success).toBe(false);
  });
});
