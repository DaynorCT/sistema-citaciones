import { describe, expect, it } from "vitest";

import {
  actualizarPlantillaSchema,
  crearPlantillaSchema,
} from "@/citaciones/plantilla-schemas";

describe("plantilla-schemas", () => {
  it("acepta crear con nombre", () => {
    const parsed = crearPlantillaSchema.safeParse({ nombre: " Citación padres " });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.nombre).toBe("Citación padres");
    }
  });

  it("rechaza patch vacío", () => {
    const parsed = actualizarPlantillaSchema.safeParse({});
    expect(parsed.success).toBe(false);
  });

  it("acepta patch solo de contenido PDF", () => {
    const parsed = actualizarPlantillaSchema.safeParse({
      contenido: { pdf: { citacion_titulo: "Citación" } },
    });
    expect(parsed.success).toBe(true);
  });
});
