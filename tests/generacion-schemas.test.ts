import { describe, expect, it } from "vitest";

import { crearGeneracionSchema } from "@/citaciones/generacion-schemas";

describe("generacion-schemas", () => {
  it("acepta una generación mínima válida", () => {
    const parsed = crearGeneracionSchema.safeParse({
      nombre: " Prueba ",
      plantillaId: "tpl_1",
      datosGenerales: {
        fechaEmision: "2025-11-30",
        fechaReunion: "2025-12-05",
        horaReunion: "18:00",
      },
      destinatarios: [{ nombre: "Luis", referencia: "3° A" }],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.nombre).toBe("Prueba");
    }
  });

  it("rechaza sin destinatarios", () => {
    const parsed = crearGeneracionSchema.safeParse({
      nombre: "X",
      plantillaId: "tpl_1",
      datosGenerales: {
        fechaEmision: "2025-11-30",
        fechaReunion: "2025-12-05",
        horaReunion: "18:00",
      },
      destinatarios: [],
    });
    expect(parsed.success).toBe(false);
  });
});
